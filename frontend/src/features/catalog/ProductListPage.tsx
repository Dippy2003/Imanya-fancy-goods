import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../../services/endpoints';
import { ProductAdmin, Category } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';
import { ProductModal } from './ProductModal';
import { ProductImportModal } from './ProductImportModal';
import { PhotoUploadModal } from './PhotoUploadModal';
import { Plus, Edit2, Trash2, Search, Package, AlertTriangle, Images, X, Percent, FileSpreadsheet, ImagePlus, Download, PackageCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { notifyCatalogUpdated } from '../../utils/catalogSync';

const PAGE_SIZE = 50;
// "Make all available" tops every product up to this many items, so customers can order it.
const FILL_STOCK_TARGET = 1000;

export const ProductListPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategoryParam = searchParams.get('category_id');

  const [products, setProducts] = useState<ProductAdmin[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(
    initialCategoryParam ? Number(initialCategoryParam) : undefined
  );
  const [discountFilter, setDiscountFilter] = useState<'all' | 'discounted'>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPhotosOpen, setIsPhotosOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [isFillOpen, setIsFillOpen] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [fillError, setFillError] = useState('');
  const [fillDone, setFillDone] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [editingProduct, setEditingProduct] = useState<ProductAdmin | null>(null);
  const [previewProduct, setPreviewProduct] = useState<ProductAdmin | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    const catId = searchParams.get('category_id');
    if (catId) {
      setSelectedCategory(Number(catId));
    }
  }, [searchParams]);

  // Go back to the first page whenever the filters change
  useEffect(() => {
    setPage(1);
  }, [selectedCategory, debouncedSearch]);

  useEffect(() => {
    loadProducts();
  }, [selectedCategory, debouncedSearch, page]);

  const loadCategories = async () => {
    try {
      const res = await adminApi.getCategories();
      if (res.success && res.data) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadProducts = async () => {
    try {
      setIsLoading(true);
      const res = await adminApi.getProducts({
        category_id: selectedCategory,
        search: debouncedSearch || undefined,
        page,
        limit: PAGE_SIZE,
      });
      if (res.success && res.data) {
        setProducts(res.data);
        setTotalPages(Math.max(1, res.meta?.total_pages || 1));
        setTotalItems(res.meta?.total_items ?? res.data.length);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        'Delete this product?\n\nIt will be removed from the shop, admin lists and customer carts. ' +
          'If it was ordered before, those past orders and stock records will still show its name and price.'
      )
    )
      return;
    try {
      const res: any = await adminApi.deleteProduct(id);
      notifyCatalogUpdated();
      await loadProducts();
      alert(res?.message || 'Product deleted.');
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to delete product');
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    setExportError('');
    try {
      const blob = await adminApi.exportProductsZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `imanya-products-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Could not download the products. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFillStock = async () => {
    const target = FILL_STOCK_TARGET;
    setIsFilling(true);
    setFillError('');
    try {
      const res = await adminApi.fillAllStock(target);
      const changed = res.data?.products_changed ?? 0;
      setFillDone(
        changed === 0
          ? 'Every product is already available. Nothing changed.'
          : `Done: ${changed} product${changed === 1 ? ' is' : 's are'} now available to order.`
      );
      setIsFillOpen(false);
      notifyCatalogUpdated();
      await loadProducts();
    } catch (err: any) {
      setFillError(err.response?.data?.error?.message || 'Could not update stock. Please try again.');
    } finally {
      setIsFilling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">Product Catalogue</h2>
          <p className="text-xs text-gray-500">
            Manage SKUs, product pricing (Rs.), stock indicators, and photo galleries (up to 5 photos)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsImportOpen(true)}
            className="flex items-center gap-1.5"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Import from Excel</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
            isLoading={isExporting}
            className="flex items-center gap-1.5"
            title="Download all products as a zip: an Excel sheet plus every photo"
          >
            {!isExporting && <Download className="h-4 w-4" />}
            <span>{isExporting ? 'Preparing zip…' : 'Export all (ZIP)'}</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setFillError('');
              setFillDone('');
              setIsFillOpen(true);
            }}
            className="flex items-center gap-1.5"
            title="Give every product enough stock so customers can order it"
          >
            <PackageCheck className="h-4 w-4" />
            <span>Make all available</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsPhotosOpen(true)}
            className="flex items-center gap-1.5"
          >
            <ImagePlus className="h-4 w-4" />
            <span>Upload Photos</span>
          </Button>
          <Button
            onClick={() => {
              setEditingProduct(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>New Product</span>
          </Button>
        </div>
      </div>
      {isExporting && (
        <p className="text-xs text-gray-500 -mt-3">
          Collecting every product and photo. This can take a minute; keep this page open.
        </p>
      )}
      {fillDone && (
        <div className="-mt-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-xl font-medium flex items-center justify-between gap-2">
          <span>{fillDone}</span>
          <button type="button" onClick={() => setFillDone('')} aria-label="Dismiss" className="text-emerald-700 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <Modal isOpen={isFillOpen} onClose={() => !isFilling && setIsFillOpen(false)} title="Make all products available">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Every product will be in stock, so customers can order anything in the shop.
            Products that already have plenty of stock are not changed.
          </p>
          {fillError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">{fillError}</div>
          )}
          <div className="pt-3 border-t border-gray-100 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setIsFillOpen(false)} disabled={isFilling}>
              Cancel
            </Button>
            <Button type="button" onClick={handleFillStock} isLoading={isFilling}>
              Make all available
            </Button>
          </div>
        </div>
      </Modal>
      {exportError && (
        <div className="-mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
          {exportError}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by SKU or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Discount Filter Pills */}
          <div className="flex items-center bg-gray-100 p-0.5 rounded-xl border border-gray-200 text-xs">
            <button
              type="button"
              onClick={() => setDiscountFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all ${
                discountFilter === 'all'
                  ? 'bg-white text-gray-900 shadow-2xs'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              All Items ({totalItems})
            </button>
            <button
              type="button"
              onClick={() => setDiscountFilter('discounted')}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 ${
                discountFilter === 'discounted'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-emerald-700 hover:text-emerald-800'
              }`}
            >
              <Percent className="h-3 w-3" />
              <span>Discounted ({products.filter((p) => p.is_discount_active).length})</span>
            </button>
          </div>

          <select
            value={selectedCategory || ''}
            onChange={(e) => {
              const val = e.target.value ? Number(e.target.value) : undefined;
              setSelectedCategory(val);
              if (val) {
                setSearchParams({ category_id: String(val) });
              } else {
                setSearchParams({});
              }
            }}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {selectedCategory && (
            <button
              onClick={() => {
                setSelectedCategory(undefined);
                setSearchParams({});
              }}
              className="px-2.5 py-1.5 text-xs text-gray-500 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex items-center gap-1"
              title="Clear category filter"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear Filter</span>
            </button>
          )}
        </div>
      </div>

      <Card>
        {isLoading ? (
          <Spinner />
        ) : products.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <Package className="h-10 w-10 mx-auto text-gray-300 mb-2" />
            <p className="text-sm font-medium">No products found matching criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-gray-400 font-semibold border-b border-gray-100">
                <tr>
                  <th className="pb-3">Product / SKU</th>
                  <th className="pb-3">Category</th>
                  <th className="pb-3">Sell Price</th>
                  <th className="pb-3">Discount</th>
                  <th className="pb-3">Cost Price</th>
                  <th className="pb-3">Stock (Current / Alloc)</th>
                  <th className="pb-3">Available</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 font-medium text-gray-700">
                {products
                  .filter((p) => discountFilter === 'all' || p.is_discount_active)
                  .map((p) => {
                  const imageCount = p.images?.length || 0;

                  return (
                    <tr key={p.id} className="hover:bg-gray-50/50">
                      <td className="py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            onClick={() => {
                              if (imageCount > 0) {
                                setPreviewProduct(p);
                                setActivePhotoIdx(0);
                              }
                            }}
                            className={`w-11 h-11 rounded-xl bg-gray-100 flex-shrink-0 overflow-hidden flex items-center justify-center relative border border-gray-200 shadow-2xs ${
                              imageCount > 0 ? 'cursor-pointer hover:ring-2 hover:ring-blue-500' : ''
                            }`}
                            title={imageCount > 0 ? `Click to view all ${imageCount} photos` : 'No photos uploaded'}
                          >
                            {imageCount > 0 ? (
                              <>
                                <img
                                  src={p.images[0].image_url}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                                {imageCount > 1 && (
                                  <span className="absolute bottom-0 right-0 bg-slate-900/80 text-white text-[8px] font-bold px-1 rounded-tl">
                                    {imageCount}📷
                                  </span>
                                )}
                              </>
                            ) : (
                              <Package className="h-5 w-5 text-gray-400" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">{p.name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="font-mono text-gray-400 text-[11px]">{p.sku}</span>
                              <span className="text-[10px] font-bold text-[#2C6291] bg-[#EBF2F7] px-1.5 py-0.2 rounded border border-[#2C6291]/20">
                                Min: {p.min_order_quantity || 1}
                              </span>
                              {imageCount > 0 && (
                                <span className="text-[10px] text-blue-600 font-medium bg-blue-50 px-1.5 py-0.2 rounded">
                                  {imageCount} {imageCount === 1 ? 'photo' : 'photos'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5">{p.category_name}</td>
                      <td className="py-3.5">
                        {p.is_discount_active ? (
                          <div>
                            <span className="line-through text-gray-400 text-[11px] block">
                              {formatCurrency(p.selling_price)}
                            </span>
                            <span className="font-black text-emerald-700">
                              {formatCurrency(p.discounted_price || p.selling_price)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-bold text-gray-900">
                            {formatCurrency(p.selling_price)}
                          </span>
                        )}
                        <span className="text-[10px] text-gray-400 font-normal ml-0.5">/{p.unit_of_measure}</span>
                      </td>
                      <td className="py-3.5">
                        {p.is_discount_enabled && p.discount_percent ? (
                          <div className="space-y-0.5">
                            {p.discount_status === 'ACTIVE' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {p.discount_percent}% OFF (Active)
                              </span>
                            )}
                            {p.discount_status === 'SCHEDULED' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                {p.discount_percent}% OFF (Scheduled)
                              </span>
                            )}
                            {p.discount_status === 'EXPIRED' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                {p.discount_percent}% OFF (Expired)
                              </span>
                            )}
                            {(!p.discount_status || p.discount_status === 'DISABLED') && (
                              <span className="text-gray-400 text-[11px]">—</span>
                            )}
                            {p.discount_end_date && p.discount_status === 'ACTIVE' && (
                              <span className="text-[10px] text-gray-400 block">
                                Ends: {formatDate(p.discount_end_date)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400 text-[11px]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 font-mono text-gray-500">{formatCurrency(p.cost_price)}</td>
                      <td className="py-3.5 text-gray-500">
                        {p.current_stock} / <span className="text-amber-600">{p.allocated_stock}</span>
                      </td>
                      <td className="py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold ${p.is_low_stock ? 'text-amber-600' : 'text-gray-900'}`}>
                            {p.available_stock}
                          </span>
                          {p.is_low_stock && (
                            <span title="Low stock threshold reached">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5">
                        <Badge variant={p.is_active ? 'green' : 'gray'}>
                          {p.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3.5 text-right space-x-2">
                        <button
                          onClick={() => {
                            setEditingProduct(p);
                            setIsModalOpen(true);
                          }}
                          className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                          title="Edit Product & Photos"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(p.id)}
                          className="p-1 text-gray-400 hover:text-rose-600 transition-colors"
                          title="Delete Product"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-2 border-t border-gray-100 text-xs text-gray-500">
            <span>
              Page {page} of {totalPages} · {totalItems} products
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || isLoading}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || isLoading}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Multi-Photo Viewer Modal for Admin Inspection */}
      {previewProduct && previewProduct.images?.length > 0 && (
        <Modal
          isOpen={!!previewProduct}
          onClose={() => setPreviewProduct(null)}
          title={`Photos: ${previewProduct.name} (${previewProduct.images.length}/5 photos)`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="aspect-4/3 rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center border border-gray-200">
              <img
                src={previewProduct.images[activePhotoIdx]?.image_url}
                alt={previewProduct.name}
                className="w-full h-full object-contain"
              />
            </div>

            {/* Thumbnail row */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {previewProduct.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                    activePhotoIdx === idx
                      ? 'border-blue-600 ring-2 ring-blue-200 scale-105'
                      : 'border-gray-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={img.image_url} alt="Thumb" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
              <span className="text-xs text-gray-500 font-mono">SKU: {previewProduct.sku}</span>
              <Button
                variant="outline"
                onClick={() => setPreviewProduct(null)}
              >
                Close Preview
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <ProductImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImported={() => {
          notifyCatalogUpdated();
          loadProducts();
          loadCategories();
        }}
      />

      <PhotoUploadModal
        isOpen={isPhotosOpen}
        onClose={() => setIsPhotosOpen(false)}
        onUploaded={() => {
          notifyCatalogUpdated();
          loadProducts();
        }}
      />

      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          loadProducts();
          loadCategories();
        }}
        productToEdit={editingProduct}
        categories={categories}
        onCategoriesChange={loadCategories}
      />
    </div>
  );
};
