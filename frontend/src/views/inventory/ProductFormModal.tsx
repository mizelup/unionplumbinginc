import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { categoriesApi } from '../../api/categoriesApi';
import { productsApi } from '../../api/productsApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { useDebounce } from '../../hooks/useDebounce';
import { formatMoney, todayISO } from '../../utils/format';
import type { PricePreview, Product } from '../../types/product';

export interface SaveInfo {
  created: boolean;
  pendingReview: boolean;
  imageError: boolean;
}

interface Props {
  product?: Product;
  defaultCategoryId?: string;
  onClose: () => void;
  onSaved: (info: SaveInfo) => void;
}

const MAX_IMAGE = 4 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ProductFormModal({ product, defaultCategoryId, onClose, onSaved }: Props) {
  const categories = useResource(categoriesApi.list);
  const suppliers = useResource(productsApi.suppliers);

  const [code, setCode] = useState(product?.code ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? defaultCategoryId ?? '');
  const [supplier, setSupplier] = useState(product?.supplier ?? '');
  const [price, setPrice] = useState(product?.purchase_price ?? '');
  const [purchasedAt, setPurchasedAt] = useState(product?.purchased_at ?? todayISO());
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [noMin, setNoMin] = useState(product ? product.min_stock === null : false);
  const [minStock, setMinStock] = useState(String(product?.min_stock ?? 5));

  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  const [preview, setPreview] = useState<PricePreview | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const debouncedPrice = useDebounce(price, 400);
  const priceChanged = !product || Number(price) !== Number(product.purchase_price);

  useEffect(() => {
    const n = Number(debouncedPrice);
    if (!debouncedPrice || !(n > 0)) { setPreview(null); return; }
    let cancelled = false;
    productsApi.pricePreview(n)
      .then((p) => { if (!cancelled) setPreview(p); })
      .catch(() => { if (!cancelled) setPreview(null); });
    return () => { cancelled = true; };
  }, [debouncedPrice]);

  useEffect(() => {
    if (!file) { setFilePreview(null); return; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shownImage = filePreview ?? (removeImage ? null : (product?.image_url ?? null));

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    if (!IMAGE_TYPES.includes(picked.type)) return setErrors(['Usa una imagen JPG, PNG o WEBP']);
    if (picked.size > MAX_IMAGE) return setErrors(['La imagen supera los 4 MB']);
    setErrors([]);
    setFile(picked);
    setRemoveImage(false);
  };

  const clearImage = () => { setFile(null); setRemoveImage(true); };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    const payload = {
      code: code.trim(),
      name: name.trim(),
      categoryId,
      supplier: supplier.trim() || undefined,
      purchasePrice: Number(price),
      stock: Number(stock),
      minStock: noMin ? null : Number(minStock),
      purchasedAt,
    };
    try {
      const saved = product
        ? await productsApi.update(product.id, payload)
        : await productsApi.create(payload);

      let imageError = false;
      try {
        if (file) await productsApi.uploadImage(saved.id, file);
        else if (removeImage && product?.image_url) await productsApi.removeImage(saved.id);
      } catch {
        imageError = true;
      }

      onSaved({ created: !product, pendingReview: saved.price_status === 'pending_review', imageError });
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={product ? 'Editar producto' : 'Nuevo producto'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" form="product-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : product ? 'Guardar cambios' : 'Crear producto'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit}>
        {errors.length > 0 && <div className="alert alert--error">{errors.map((m) => <p key={m}>{m}</p>)}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-code">Código</label>
            <input id="p-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} required />
          </div>
          <div className="field">
            <label htmlFor="p-category">Categoría</label>
            <select id="p-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              <option value="" disabled>Selecciona...</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="p-name">Nombre</label>
          <input id="p-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} required />
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-supplier">Proveedor</label>
            <input id="p-supplier" list="suppliers-list" value={supplier} onChange={(e) => setSupplier(e.target.value)} maxLength={120} />
            <datalist id="suppliers-list">
              {suppliers.data?.map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="p-date">Fecha de compra</label>
            <input id="p-date" type="date" value={purchasedAt} onChange={(e) => setPurchasedAt(e.target.value)} required />
          </div>
        </div>

        <div className="field">
          <label htmlFor="p-price">Costo de compra (USD)</label>
          <input id="p-price" type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
          <small>El sistema suma el 2.8% de taxes y aplica la tabla de rangos automáticamente.</small>
        </div>

        {preview && priceChanged && (
          <div className="price-preview">
            <div><span>Costo</span><strong>{formatMoney(preview.purchase_price)}</strong></div>
            <div><span>Taxes (2.8%)</span><strong>+ {formatMoney(preview.tax_amount)}</strong></div>
            <div><span>Costo con taxes</span><strong>{formatMoney(preview.cost_with_tax)}</strong></div>
            {preview.price_status === 'pending_review' ? (
              <p className="price-preview__alert">
                Este valor supera los $1,500: no se aplica incremento automático. El producto se guardará{' '}
                <strong>en revisión especial</strong> y un administrador deberá aprobar su precio.
              </p>
            ) : (
              <>
                {preview.profit && <div><span>Utilidad (según rango)</span><strong>+ {formatMoney(preview.profit)}</strong></div>}
                <div className="price-preview__total">
                  <span>Precio de venta</span><strong>{formatMoney(preview.sale_price)}</strong>
                </div>
              </>
            )}
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="p-stock">Stock actual</label>
            <input id="p-stock" type="number" min="0" step="1" value={stock} onChange={(e) => setStock(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="p-min">Stock mínimo</label>
            <input id="p-min" type="number" min="0" step="1" value={minStock} onChange={(e) => setMinStock(e.target.value)} disabled={noMin} required={!noMin} />
            <label className="check">
              <input type="checkbox" checked={noMin} onChange={(e) => setNoMin(e.target.checked)} />
              Sin stock mínimo
            </label>
          </div>
        </div>

        <div className="field">
          <label>Imagen</label>
          <div className="upload">
            {shownImage
              ? <img src={shownImage} alt="" className="upload__preview" />
              : <div className="upload__empty"><ImagePlus size={22} /><span>JPG, PNG o WEBP · máx. 4 MB</span></div>}
            <div className="upload__actions">
              <label className="btn btn--outline">
                {shownImage ? 'Cambiar' : 'Seleccionar'}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onFile} />
              </label>
              {shownImage && (
                <button type="button" className="btn btn--ghost" onClick={clearImage}>
                  <Trash2 size={15} /> Quitar
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}