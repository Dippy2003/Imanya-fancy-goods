import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ImagePlus } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { adminApi } from '../../services/endpoints';
import { SkuLookupItem } from '../../types';
import { apiErrorMessage, parsePhotoName, PhotoName, runInPool, shrinkPhoto } from './bulkPhotos';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: () => void;
}

interface PlannedPhoto extends PhotoName {
  product: SkuLookupItem;
}

interface Failure {
  name: string;
  message: string;
}

const MAX_PHOTOS = 5;

export const PhotoUploadModal: React.FC<Props> = ({ isOpen, onClose, onUploaded }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [planned, setPlanned] = useState<PlannedPhoto[]>([]);
  const [skipped, setSkipped] = useState<Failure[]>([]);
  const [stage, setStage] = useState<'pick' | 'matching' | 'ready' | 'uploading' | 'done'>('pick');
  const [progress, setProgress] = useState(0);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [error, setError] = useState('');

  // Warn before leaving the page while photos are still uploading
  useEffect(() => {
    if (stage !== 'uploading') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [stage]);

  const reset = () => {
    setPlanned([]);
    setSkipped([]);
    setFailures([]);
    setProgress(0);
    setError('');
    setStage('pick');
    if (inputRef.current) inputRef.current.value = '';
  };

  const close = () => {
    if (stage === 'uploading') return;
    reset();
    onClose();
  };

  const match = async (files: File[]) => {
    reset();
    setStage('matching');
    const names = files.map(parsePhotoName);
    try {
      const lookup = new Set<string>();
      names.forEach((n) => {
        lookup.add(n.stem);
        lookup.add(n.base);
      });
      const res = await adminApi.lookupSkus([...lookup].filter((s) => s.length <= 64));
      const bySku = new Map((res.data || []).map((p) => [p.sku.toLowerCase(), p]));

      const plan: PlannedPhoto[] = [];
      const skip: Failure[] = [];
      for (const n of names) {
        const exact = bySku.get(n.stem.toLowerCase());
        const product = exact || bySku.get(n.base.toLowerCase());
        if (!product) {
          skip.push({ name: n.file.name, message: 'no product has this SKU' });
          continue;
        }
        plan.push(exact ? { ...n, base: n.stem, order: 0, product } : { ...n, product });
      }

      // Keep each product within the 5-photo limit, in photo-number order
      plan.sort((a, b) => a.product.sku.localeCompare(b.product.sku) || a.order - b.order || a.stem.localeCompare(b.stem));
      const used = new Map<string, number>();
      const accepted: PlannedPhoto[] = [];
      for (const p of plan) {
        const count = used.get(p.product.id) ?? p.product.image_count;
        if (count >= MAX_PHOTOS) {
          skip.push({ name: p.file.name, message: `${p.product.sku} already has ${MAX_PHOTOS} photos` });
          continue;
        }
        used.set(p.product.id, count + 1);
        accepted.push(p);
      }
      setPlanned(accepted);
      setSkipped(skip);
      setStage('ready');
    } catch (err: any) {
      setError(apiErrorMessage(err, 'Could not match the photos to products.'));
      setStage('pick');
    }
  };

  const upload = async () => {
    setStage('uploading');
    setProgress(0);
    const failed: Failure[] = [];
    // Photos of the same product go one after another so their order is kept
    const groups = new Map<string, PlannedPhoto[]>();
    planned.forEach((p) => groups.set(p.product.id, [...(groups.get(p.product.id) || []), p]));
    await runInPool(
      [...groups.values()],
      3,
      async (photos) => {
        for (const p of photos) {
          try {
            const file = await shrinkPhoto(p.file);
            await adminApi.uploadProductImage(p.product.id, file, false);
          } catch (err: any) {
            failed.push({ name: p.file.name, message: apiErrorMessage(err) });
          }
          setProgress((n) => n + 1);
        }
      },
      () => {},
    );
    setFailures(failed);
    setStage('done');
    onUploaded();
  };

  const productsCount = new Set(planned.map((p) => p.product.id)).size;

  return (
    <Modal isOpen={isOpen} onClose={close} title="Upload product photos" maxWidth="2xl">
      <div className="space-y-4 text-sm">
        {stage === 'done' ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <p className="font-semibold">
                {planned.length - failures.length} of {planned.length} photos uploaded.
              </p>
            </div>
            {failures.length > 0 && <FailureList title="Not uploaded" items={failures} />}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={reset}>Upload more</Button>
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="text-xs text-gray-600 space-y-1">
              <p>Name each photo with the product's SKU, then select them all at once:</p>
              <ul className="list-disc pl-5 font-mono text-[11px]">
                <li>GIFT-001.jpg → main photo of GIFT-001</li>
                <li>GIFT-001-2.jpg, GIFT-001-3.jpg → more photos of GIFT-001</li>
              </ul>
              <p>JPG, PNG or WebP, up to 5 photos per product. Big phone photos are made smaller before uploading.</p>
            </div>

            <Button
              onClick={() => inputRef.current?.click()}
              disabled={stage === 'matching' || stage === 'uploading'}
              className="flex items-center gap-1.5"
            >
              <ImagePlus className="h-4 w-4" />
              {stage === 'matching' ? 'Matching…' : planned.length || skipped.length ? 'Choose other photos' : 'Choose photos'}
            </Button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length) match(files);
              }}
            />

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {(stage === 'ready' || stage === 'uploading') && (
              <div className="space-y-3">
                <p className="text-xs text-gray-700">
                  <span className="font-semibold">{planned.length}</span> photos match{' '}
                  <span className="font-semibold">{productsCount}</span> products.
                  {skipped.length > 0 && ` ${skipped.length} will be skipped.`}
                </p>
                {skipped.length > 0 && <FailureList title="Skipped" items={skipped} />}
                {stage === 'uploading' && <ProgressBar done={progress} total={planned.length} label="Uploading photos" />}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" onClick={close} disabled={stage === 'uploading'}>Cancel</Button>
              <Button onClick={upload} disabled={stage !== 'ready' || planned.length === 0}>
                {stage === 'uploading' ? 'Uploading… keep this page open' : `Upload ${planned.length || ''} photos`}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

export const ProgressBar: React.FC<{ done: number; total: number; label: string }> = ({ done, total, label }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-[11px] text-gray-500">
      <span>{label}… keep this page open</span>
      <span>
        {done} / {total}
      </span>
    </div>
    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
      <div
        className="h-full bg-blue-600 transition-all"
        style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }}
      />
    </div>
  </div>
);

export const FailureList: React.FC<{ title: string; items: Failure[] }> = ({ title, items }) => (
  <div className="max-h-44 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
    <p className="font-semibold mb-1">{title}</p>
    <ul className="space-y-0.5">
      {items.map((f, i) => (
        <li key={i} className="break-all">
          <span className="font-mono">{f.name}</span> — {f.message}
        </li>
      ))}
    </ul>
  </div>
);
