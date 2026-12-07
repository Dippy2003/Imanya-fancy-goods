import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FolderOpen, ImagePlus, Upload } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { adminApi } from '../../services/endpoints';
import { ProductImportIssue, ProductImportResult } from '../../types';
import { apiErrorMessage, runInPool, shrinkPhoto } from './bulkPhotos';
import { FailureList, ProgressBar } from './PhotoUploadModal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.error?.message ||
  (err?.code === 'ECONNABORTED' ? 'The server took too long to answer. Check the product list before trying again.' : fallback);

const IssueList: React.FC<{ issues: ProductImportIssue[]; tone: 'error' | 'warning' }> = ({ issues, tone }) => (
  <div
    className={`max-h-56 overflow-y-auto rounded-xl border text-xs ${
      tone === 'error' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'
    }`}
  >
    <table className="w-full text-left">
      <thead className={`sticky top-0 ${tone === 'error' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
        <tr>
          <th className="px-3 py-1.5 font-semibold">Row</th>
          <th className="px-3 py-1.5 font-semibold">SKU</th>
          <th className="px-3 py-1.5 font-semibold">Problem</th>
        </tr>
      </thead>
      <tbody>
        {issues.map((i, idx) => (
          <tr key={idx} className="border-t border-white/60 align-top">
            <td className="px-3 py-1.5 font-mono">{i.row}</td>
            <td className="px-3 py-1.5 font-mono break-all">{i.sku || '—'}</td>
            <td className="px-3 py-1.5">
              {i.column && <span className="font-semibold">{i.column}: </span>}
              {i.message}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const ProductImportModal: React.FC<Props> = ({ isOpen, onClose, onImported }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  // Photos chosen from the computer, by lower-case file name
  const [photoFiles, setPhotoFiles] = useState<Map<string, File>>(new Map());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ProductImportResult | null>(null);
  const [done, setDone] = useState<ProductImportResult | null>(null);
  const [busy, setBusy] = useState<'' | 'template' | 'check' | 'import'>('');
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState<{
    done: number;
    total: number;
    failed: { name: string; message: string }[];
    running: boolean;
    skipped: number;
  } | null>(null);

  useEffect(() => {
    if (!photos?.running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [photos?.running]);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setDone(null);
    setError('');
    setPhotos(null);
    setPhotoFiles(new Map());
    if (inputRef.current) inputRef.current.value = '';
  };

  const addPhotoFiles = (list: FileList | null) => {
    if (!list) return;
    setPhotoFiles((prev) => {
      const next = new Map(prev);
      Array.from(list).forEach((f) => next.set(f.name.toLowerCase(), f));
      return next;
    });
  };

  const close = () => {
    if (busy === 'import' || photos?.running) return; // never abandon an import half way
    reset();
    onClose();
  };

  const downloadTemplate = async () => {
    setBusy('template');
    setError('');
    try {
      const blob = await adminApi.downloadProductImportTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'product-import-template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not download the template. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const check = async (picked: File) => {
    setFile(picked);
    setPreview(null);
    setDone(null);
    setError('');
    setBusy('check');
    try {
      const res = await adminApi.importProducts(picked, true);
      setPreview(res.data);
    } catch (err: any) {
      setError(errorMessage(err, 'Could not read the file.'));
    } finally {
      setBusy('');
    }
  };

  const runImport = async () => {
    if (!file) return;
    setBusy('import');
    setError('');
    try {
      const res = await adminApi.importProducts(file, false);
      if (res.data.imported) {
        setDone(res.data);
        setPreview(null);
        onImported();
        uploadPhotos(res.data);
      } else {
        setPreview(res.data); // the data changed since the check
      }
    } catch (err: any) {
      setError(errorMessage(err, 'The import failed. Nothing was saved.'));
    } finally {
      setBusy('');
    }
  };

  // After the import, each photo (a chosen file or a link) is sent with its own request, a few at a time.
  const uploadPhotos = async (result: ProductImportResult) => {
    type Job = { row: number; sku: string; product_id: string; file?: string; url?: string };
    const stem = (n: string) => n.toLowerCase().replace(/\.[^.]+$/, '');
    const byProduct = new Map<string, Job[]>();
    let skippedExisting = 0;
    for (const p of result.pending_images || []) {
      const existing = new Set((p.existing_photos || []).map(stem));
      const jobs: Job[] = [];
      for (const file of p.files || []) {
        if (existing.has(stem(file))) skippedExisting++; // already uploaded by an earlier import
        else jobs.push({ row: p.row, sku: p.sku, product_id: p.product_id, file });
      }
      (p.urls || []).forEach((url) => jobs.push({ row: p.row, sku: p.sku, product_id: p.product_id, url }));
      if (jobs.length) byProduct.set(p.product_id, jobs);
    }
    const total = [...byProduct.values()].reduce((n, j) => n + j.length, 0);
    if (total === 0) {
      if (skippedExisting) setPhotos({ done: 0, total: 0, failed: [], running: false, skipped: skippedExisting });
      return;
    }
    const failed: { name: string; message: string }[] = [];
    setPhotos({ done: 0, total, failed, running: true, skipped: skippedExisting });
    // Photos of one product go in order, so the first one becomes the main photo
    await runInPool([...byProduct.values()], 3, async (list) => {
      for (const j of list) {
        const label = `Row ${j.row} · ${j.sku} · ${j.file || j.url}`;
        try {
          if (j.file) {
            const picked = photoFiles.get(j.file.toLowerCase());
            if (!picked) throw new Error('this photo was not selected');
            await adminApi.uploadProductImage(j.product_id, await shrinkPhoto(picked), false);
          } else if (j.url) {
            await adminApi.addProductImageFromUrl(j.product_id, j.url);
          }
        } catch (err: any) {
          failed.push({ name: label, message: apiErrorMessage(err, 'Could not upload this photo') });
        }
        setPhotos((p) => p && { ...p, done: p.done + 1 });
      }
    }, () => {});
    setPhotos((p) => p && { ...p, failed: [...failed], running: false });
    onImported();
  };

  const wantedFiles = preview?.image_files || [];
  const missingFiles = wantedFiles.filter((n) => !photoFiles.has(n.toLowerCase()));

  const canImport = preview && preview.errors.length === 0 && preview.to_create + preview.to_update > 0;

  return (
    <Modal isOpen={isOpen} onClose={close} title="Import products from Excel" maxWidth="2xl">
      <div className="space-y-4 text-sm">
        {done ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Import finished</p>
                <p className="text-xs mt-1">
                  {done.to_create} product{done.to_create === 1 ? '' : 's'} added, {done.to_update} updated
                  {done.new_categories.length > 0 && `, ${done.new_categories.length} new categor${done.new_categories.length === 1 ? 'y' : 'ies'}`}.
                </p>
              </div>
            </div>
            {done.warnings.length > 0 && <IssueList issues={done.warnings} tone="warning" />}
            {photos && (
              photos.running ? (
                <ProgressBar done={photos.done} total={photos.total} label="Uploading photos" />
              ) : (
                <p className="text-xs text-gray-700">
                  {photos.total - photos.failed.length} of {photos.total} photos uploaded.
                  {photos.skipped > 0 && ` ${photos.skipped} were already on their products and were skipped.`}
                </p>
              )
            )}
            {photos && !photos.running && photos.failed.length > 0 && (
              <FailureList
                title="These photos were not added. Add them from the product's edit screen, or fix them and import the sheet again (photos already added are not repeated)."
                items={photos.failed}
              />
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={reset} disabled={photos?.running}>Import another file</Button>
              <Button onClick={close} disabled={photos?.running}>Done</Button>
            </div>
          </div>
        ) : (
          <>
            <ol className="list-decimal pl-5 space-y-1 text-xs text-gray-600">
              <li>Download the template and fill one product per row. Columns marked * are required.</li>
              <li>For photos on your computer, type their file names in the Image Files column (for example IMG_4521.jpg).</li>
              <li>Upload the saved file, then select the photos. We check every row first; nothing is saved yet.</li>
              <li>If all rows are fine, press Import. Products whose SKU already exists are updated.</li>
            </ol>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={downloadTemplate} disabled={!!busy} className="flex items-center justify-center gap-1.5">
                <Download className="h-4 w-4" />
                {busy === 'template' ? 'Preparing…' : 'Download template'}
              </Button>
              <Button onClick={() => inputRef.current?.click()} disabled={!!busy} className="flex items-center justify-center gap-1.5">
                <Upload className="h-4 w-4" />
                {file ? 'Choose another file' : 'Choose Excel file'}
              </Button>
              <input
                ref={photoInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => addPhotoFiles(e.target.files)}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                className="hidden"
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                onChange={(e) => addPhotoFiles(e.target.files)}
              />
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) check(picked);
                }}
              />
            </div>

            {file && (
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <FileSpreadsheet className="h-4 w-4" />
                {file.name}
                {busy === 'check' && <span className="text-blue-600">— checking…</span>}
              </p>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {preview && (
              <div className="space-y-3">
                {preview.errors.length > 0 ? (
                  <>
                    <p className="text-xs font-semibold text-red-700">
                      {preview.errors.length} problem{preview.errors.length === 1 ? '' : 's'} found in {preview.total_rows} rows.
                      Fix them in Excel, save, and choose the file again. Nothing has been saved.
                    </p>
                    <IssueList issues={preview.errors} tone="error" />
                  </>
                ) : (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-gray-50 border border-gray-200 p-3">
                      <p className="text-lg font-bold text-gray-900">{preview.to_create}</p>
                      <p className="text-[11px] text-gray-500">new products</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 border border-gray-200 p-3">
                      <p className="text-lg font-bold text-gray-900">{preview.to_update}</p>
                      <p className="text-[11px] text-gray-500">existing to update</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 border border-gray-200 p-3">
                      <p className="text-lg font-bold text-gray-900">{preview.new_categories.length}</p>
                      <p className="text-[11px] text-gray-500">new categories</p>
                    </div>
                  </div>
                )}
                {preview.errors.length === 0 && wantedFiles.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 space-y-2">
                    <p className="text-xs text-blue-900">
                      <span className="font-semibold">Photos:</span> the sheet lists {wantedFiles.length} photo file
                      {wantedFiles.length === 1 ? '' : 's'}. Select them from your computer
                      ({wantedFiles.length - missingFiles.length} of {wantedFiles.length} selected).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => photoInputRef.current?.click()} disabled={!!busy} className="flex items-center gap-1.5">
                        <ImagePlus className="h-4 w-4" /> Choose photos
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => folderInputRef.current?.click()} disabled={!!busy} className="flex items-center gap-1.5">
                        <FolderOpen className="h-4 w-4" /> Choose a whole folder
                      </Button>
                    </div>
                    {missingFiles.length > 0 && photoFiles.size > 0 && (
                      <p className="text-[11px] text-amber-800 break-words">
                        Not selected yet ({missingFiles.length}): {missingFiles.slice(0, 15).join(', ')}
                        {missingFiles.length > 15 && ` and ${missingFiles.length - 15} more`}. These will be skipped.
                      </p>
                    )}
                  </div>
                )}
                {preview.errors.length === 0 && preview.image_links > 0 && (
                  <p className="text-xs text-gray-600">
                    {preview.image_links} photo link{preview.image_links === 1 ? '' : 's'} will be copied to the shop's image storage after the import.
                  </p>
                )}
                {preview.errors.length === 0 && preview.new_categories.length > 0 && (
                  <p className="text-xs text-gray-600">
                    <span className="font-semibold">These categories will be created:</span> {preview.new_categories.join(', ')}.
                    If one is a spelling mistake, fix it in Excel first.
                  </p>
                )}
                {preview.warnings.length > 0 && <IssueList issues={preview.warnings} tone="warning" />}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" onClick={close} disabled={busy === 'import'}>Cancel</Button>
              <Button onClick={runImport} disabled={!canImport || !!busy}>
                {busy === 'import'
                  ? 'Importing… please wait'
                  : canImport
                    ? `Import ${preview!.to_create + preview!.to_update} products`
                    : 'Import'}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
