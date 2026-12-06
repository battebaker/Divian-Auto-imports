import React, {useEffect, useRef, useState} from 'react';
import {ImagePlus, Trash2, Upload, X} from 'lucide-react';
import {BlueprintVariant, PartCategory, SparePartItem} from '../types/catalog';
import {uploadAdminMediaFile} from '../utils/adminApi';
import {compressImageFile} from '../utils/imageCompress';

interface SparePartManagerModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  editingPart?: SparePartItem | null;
  onClose: () => void;
  onAddPartToCatalog: (part: SparePartItem) => Promise<void> | void;
  onRequestSignIn: () => void;
}

const PART_CATEGORIES: PartCategory[] = [
  'Forced Induction',
  'Braking',
  'Drivetrain',
  'Engine Timing',
  'Cooling & Ignition',
];

const BLUEPRINT_BY_CATEGORY: Record<PartCategory, BlueprintVariant> = {
  'Forced Induction': 'part-clutch',
  Braking: 'part-clutch',
  Drivetrain: 'part-clutch',
  'Engine Timing': 'part-timing',
  'Cooling & Ignition': 'part-ignition',
};

export const SparePartManagerModal: React.FC<SparePartManagerModalProps> = ({
  isOpen,
  isAdmin,
  editingPart = null,
  onClose,
  onAddPartToCatalog,
  onRequestSignIn,
}) => {
  const [brand, setBrand] = useState('Toyota Genuine');
  const [name, setName] = useState('');
  const [oemNumber, setOemNumber] = useState('');
  const [crossRefsRaw, setCrossRefsRaw] = useState('');
  const [category, setCategory] = useState<PartCategory>('Forced Induction');
  const [condition, setCondition] = useState<SparePartItem['condition']>('OEM New');
  const [compatibleRaw, setCompatibleRaw] = useState('');
  const [weightKg, setWeightKg] = useState(4.5);
  const [hsCode, setHsCode] = useState('8708.99.90');
  const [warehouse, setWarehouse] = useState<SparePartItem['warehouse']>('Osaka Parts Hub');
  const [stockQty, setStockQty] = useState(8);
  const [unitPriceUsd, setUnitPriceUsd] = useState(420);
  const [specs, setSpecs] = useState('');
  const [imageSrc, setImageSrc] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingPart) {
      setBrand(editingPart.brand);
      setName(editingPart.name);
      setOemNumber(editingPart.oemNumber);
      setCrossRefsRaw(editingPart.crossRefNumbers.join(', '));
      setCategory(editingPart.category);
      setCondition(editingPart.condition);
      setCompatibleRaw(editingPart.compatibleChassis.join(', '));
      setWeightKg(editingPart.weightKg);
      setHsCode(editingPart.hsCode);
      setWarehouse(editingPart.warehouse);
      setStockQty(editingPart.stockQty);
      setUnitPriceUsd(editingPart.unitPriceUsd);
      setSpecs(editingPart.specs);
      setImageSrc(editingPart.imageSrc);
      setImageName(editingPart.imageSrc ? 'Existing SKU Photo' : '');
    } else {
      setBrand('Toyota Genuine');
      setName('');
      setOemNumber('');
      setCrossRefsRaw('');
      setCompatibleRaw('');
      setSpecs('');
      setImageSrc(undefined);
      setImageName('');
    }
  }, [isOpen, editingPart]);

  if (!isOpen) return null;

  const handleFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageFile(file);
      let finalUrl = compressed;
      if (isAdmin) {
        try {
          finalUrl = await uploadAdminMediaFile({
            fileName: file.name,
            mimeType: 'image/webp',
            dataBase64: compressed,
          });
        } catch {
          // Keep compressed fallback if server upload is unavailable
        }
      }
      setImageSrc(finalUrl);
      setImageName(file.name);
    } catch {
      setErrorMsg('Could not process image file. Try a smaller JPG/PNG/WebP image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !oemNumber.trim() || !brand.trim()) {
      setErrorMsg('Brand, Part Name, and Primary OEM Number are required.');
      return;
    }
    const chassisList = compatibleRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (chassisList.length === 0) {
      setErrorMsg('Enter at least one compatible chassis code (e.g. GDJ150W Prado).');
      return;
    }
    if (!specs.trim()) {
      setErrorMsg('Provide concise technical specifications or fitment notes.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const newPart: SparePartItem = {
        id: editingPart?.id || `part-${Date.now().toString(36)}`,
        kind: 'part',
        brand: brand.trim(),
        name: name.trim(),
        oemNumber: oemNumber.trim().toUpperCase(),
        crossRefNumbers: crossRefsRaw
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        category,
        condition,
        compatibleChassis: chassisList,
        weightKg: Number(weightKg) || 1,
        hsCode: hsCode.trim() || '8708.99.90',
        warehouse,
        stockQty: Math.max(1, Math.round(Number(stockQty) || 1)),
        unitPriceUsd: Math.max(1, Number(unitPriceUsd) || 1),
        imageSrc,
        blueprintVariant: editingPart?.blueprintVariant || BLUEPRINT_BY_CATEGORY[category],
        specs: specs.trim(),
      };

      await onAddPartToCatalog(newPart);
      setName('');
      setOemNumber('');
      setCrossRefsRaw('');
      setCompatibleRaw('');
      setSpecs('');
      setImageSrc(undefined);
      setImageName('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save spare part.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="part-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] dark:border-[#322952] bg-white dark:bg-[#151123] text-[#141619] dark:text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E4E0] dark:border-[#2C2446] bg-white dark:bg-[#0F0C1A] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#5A606A] dark:text-purple-300/80">Osaka / Yokohama Parts Inventory</p>
            <h2 id="part-manager-title" className="font-display text-xl font-bold text-[#141619] dark:text-white">
              {editingPart ? `Edit ${editingPart.brand} ${editingPart.name}` : 'Add OEM or JDM Spare Part SKU'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close spare part manager"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] dark:border-[#2E2748] text-[#5A606A] dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-[#1D1730] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5" noValidate>
          {!isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-3.5 text-xs">
              <p className="text-[#5A606A]">
                Sign in with your Export Admin Google account to persist new SKUs to the cloud database.
                Without admin login, additions stay in your local preview session.
              </p>
              <button
                type="button"
                onClick={onRequestSignIn}
                className="h-8 rounded bg-[#141619] px-3 font-medium text-white hover:bg-[#C83228] transition-colors whitespace-nowrap cursor-pointer"
              >
                Admin Google Sign-In
              </button>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="rounded-md border border-[#C83228]/40 bg-[#C83228]/5 p-3 text-xs text-[#C83228]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Brand / Manufacturer</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Toyota Genuine, Nismo, HKS"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Primary OEM Part Number</label>
              <input
                type="text"
                value={oemNumber}
                onChange={(e) => setOemNumber(e.target.value)}
                placeholder="17201-11080"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Part Title</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="1GD-FTV VNT Turbocharger Assembly"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PartCategory)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              >
                {PART_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as SparePartItem['condition'])}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              >
                <option value="OEM New">OEM New</option>
                <option value="JDM Aftermarket New">JDM Aftermarket New</option>
                <option value="Tested Low-Km Pull">Tested Low-Km Pull</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Cross-Reference OEM Codes (comma separated)</label>
              <input
                type="text"
                value={crossRefsRaw}
                onChange={(e) => setCrossRefsRaw(e.target.value)}
                placeholder="17201-11070, 898348-0001"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Compatible Chassis (comma separated)</label>
              <input
                type="text"
                value={compatibleRaw}
                onChange={(e) => setCompatibleRaw(e.target.value)}
                placeholder="GDJ150W Prado, GDH201V HiAce"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Unit Price (USD)</label>
              <input
                type="number"
                value={unitPriceUsd}
                onChange={(e) => setUnitPriceUsd(Number(e.target.value))}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Stock Qty</label>
              <input
                type="number"
                value={stockQty}
                onChange={(e) => setStockQty(Number(e.target.value))}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">HS Code</label>
              <input
                type="text"
                value={hsCode}
                onChange={(e) => setHsCode(e.target.value)}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 font-mono text-sm text-[#141619] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Dispatch Warehouse</label>
              <select
                value={warehouse}
                onChange={(e) => setWarehouse(e.target.value as SparePartItem['warehouse'])}
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              >
                <option value="Osaka Parts Hub">Osaka Parts Hub</option>
                <option value="Yokohama Export Depot">Yokohama Export Depot</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1">Technical Specs &amp; Fitment</label>
              <input
                type="text"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="Factory-sealed box with gasket kit & electronic actuator"
                className="h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-sm text-[#141619] dark:text-white"
              />
            </div>
          </div>

          {/* Part Photo Upload */}
          <div>
            <span className="block text-xs font-medium text-[#141619] dark:text-slate-200 mb-2">
              Spare Part Photo (Auto-compressed for cloud storage)
            </span>

            {imageSrc ? (
              <div className="flex items-center gap-4 rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-[#F7F7F5] dark:bg-[#1B1630] p-3">
                <img
                  src={imageSrc}
                  alt={imageName || 'Uploaded spare part preview'}
                  className="h-20 w-28 rounded object-cover border border-[#E4E4E0] dark:border-[#2E2748]"
                />
                <div className="flex-1 min-w-0">
                  <p className="truncate font-mono text-xs text-[#141619] dark:text-white">{imageName || 'Part Photo'}</p>
                  <p className="text-[11px] text-[#5A606A] dark:text-slate-400">Optimized WebP ready for export catalog</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setImageSrc(undefined);
                    setImageName('');
                  }}
                  aria-label="Remove spare part photo"
                  className="inline-flex h-9 w-9 items-center justify-center rounded border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] text-[#5A606A] dark:text-slate-300 hover:text-[#C83228] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFile(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#C83228] bg-[#C83228]/5'
                    : 'border-[#E4E4E0] dark:border-[#2E2748] bg-[#F7F7F5] dark:bg-[#1B1630]'
                }`}
              >
                <Upload className="h-5 w-5 text-[#5A606A] dark:text-slate-400 mb-1.5" aria-hidden="true" />
                <p className="text-xs font-medium text-[#141619] dark:text-slate-200">
                  Drop spare part photo here or select a file (optional technical blueprint fallback)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFile(e.target.files)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100C1C] px-3 text-xs font-medium text-[#141619] dark:text-white hover:bg-zinc-50 dark:hover:bg-[#241D3D] cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Select Photo
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E4E0] dark:border-[#2E2748] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#1A152C] px-5 text-sm font-medium text-[#141619] dark:text-white hover:bg-[#F7F7F5] dark:hover:bg-[#241D3D] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-md bg-[#C83228] px-6 text-sm font-semibold text-white hover:bg-[#AE2920] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : editingPart
                  ? 'Save Spare Part Changes'
                  : isAdmin
                    ? 'Publish to Cloud Catalog'
                    : 'Add to Session Catalog'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
