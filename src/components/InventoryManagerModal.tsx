import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, ImagePlus, Loader2, Sparkles, Trash2, Upload, X} from 'lucide-react';
import {
  validateVehicleInput,
  VEHICLE_INVENTORY_JSON_SCHEMA,
  VehicleImageAsset,
} from '../schemas/vehicleInventorySchema';
import {BlueprintVariant, VehicleCategory, VehicleItem} from '../types/catalog';
import {
  DetectedVehicleSpecs,
  identifyVehicleFromImages,
  uploadAdminMediaFile,
} from '../utils/adminApi';
import {compressImageFile} from '../utils/imageCompress';
import {calculateVehicleCbm} from '../utils/shippingCalculator';

interface InventoryManagerModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  editingVehicle?: VehicleItem | null;
  onClose: () => void;
  onAddVehicleToCatalog: (vehicle: VehicleItem) => void;
}

interface LocalVehicleImage extends VehicleImageAsset {
  inlineBase64?: string;
  inlineMime?: string;
}

const ANGLE_TAGS: VehicleImageAsset['angleTag'][] = [
  'Exterior 3/4',
  'Interior',
  'Engine Bay',
  'Auction Sheet',
  'Underbody',
];

async function urlToBase64Image(url: string): Promise<{mimeType: string; dataBase64: string} | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const mimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)
      ? blob.type
      : 'image/jpeg';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    return {mimeType, dataBase64: dataUrl};
  } catch {
    return null;
  }
}

export const InventoryManagerModal: React.FC<InventoryManagerModalProps> = ({
  isOpen,
  isAdmin = false,
  editingVehicle = null,
  onClose,
  onAddVehicleToCatalog,
}) => {
  const [activeTab, setActiveTab] = useState<'form' | 'schema'>('form');
  const [copiedSchema, setCopiedSchema] = useState(false);

  // Admin Pricing & Yard Input
  const [fobUsdInput, setFobUsdInput] = useState('');
  const [portLocation, setPortLocation] = useState<'Yokohama Yard' | 'Kobe Yard' | 'Nagoya Hub'>('Yokohama Yard');
  const [availability, setAvailability] = useState<'Ready for Export' | 'Auction Clearing'>('Ready for Export');

  // Auto-Detected & Admin-Editable Vehicle Details
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [trim, setTrim] = useState('');
  const [year, setYear] = useState(2020);
  const [chassisCode, setChassisCode] = useState('');
  const [mileageKm, setMileageKm] = useState(0);
  const [category, setCategory] = useState<VehicleCategory>('4x4 & SUV');
  const [steering, setSteering] = useState<'RHD' | 'LHD'>('RHD');
  const [exteriorColor, setExteriorColor] = useState('');

  // Auction Grade
  const [overallGrade, setOverallGrade] = useState<'5.0' | '4.5' | '4.0' | '3.5' | '3.0' | 'R'>('4.5');
  const [exteriorGrade, setExteriorGrade] = useState('4.5');
  const [interiorGrade, setInteriorGrade] = useState('B');
  const [auctionHouse, setAuctionHouse] = useState('USS Tokyo');
  const [lotNumber, setLotNumber] = useState('');
  const [odometerVerified, setOdometerVerified] = useState(true);

  // Engine Specs
  const [engineCode, setEngineCode] = useState('');
  const [displacementCc, setDisplacementCc] = useState(2000);
  const [fuel, setFuel] = useState<
    'Petrol' | 'Petrol Turbo' | 'Diesel' | 'Diesel Turbo' | 'Hybrid' | 'Diesel Plug-in Hybrid' | 'Electric'
  >('Petrol');
  const [aspiration, setAspiration] = useState<
    'Naturally Aspirated' | 'Single Turbo' | 'Twin Turbo' | 'Supercharged' | 'Dual-Motor AWD'
  >('Naturally Aspirated');
  const [horsepowerPs, setHorsepowerPs] = useState(180);
  const [torqueNm, setTorqueNm] = useState(240);
  const [transmission, setTransmission] = useState('');
  const [drivetrain, setDrivetrain] = useState('');

  // Dimensions & Weight
  const [lengthMm, setLengthMm] = useState(4650);
  const [widthMm, setWidthMm] = useState(1820);
  const [heightMm, setHeightMm] = useState(1680);
  const [curbWeightKg, setCurbWeightKg] = useState(1650);

  // Multi-image upload + AI auto-detection state
  const [uploadedImages, setUploadedImages] = useState<LocalVehicleImage[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [identifying, setIdentifying] = useState(false);
  const [identifyStatus, setIdentifyStatus] = useState<{
    type: 'idle' | 'detecting' | 'success' | 'error';
    message: string;
  }>({type: 'idle', message: ''});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fobInputRef = useRef<HTMLInputElement>(null);
  const hasAutoDetectedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setValidationErrors([]);
    setActiveTab('form');
    setIdentifying(false);
    setIdentifyStatus({type: 'idle', message: ''});

    if (editingVehicle) {
      hasAutoDetectedRef.current = true;
      setMake(editingVehicle.make);
      setModel(editingVehicle.model);
      setTrim(editingVehicle.trim);
      setYear(editingVehicle.year);
      setChassisCode(editingVehicle.chassisCode);
      setMileageKm(editingVehicle.mileageKm);
      setCategory(editingVehicle.category);
      setPortLocation(editingVehicle.portLocation);
      setSteering(editingVehicle.steering);
      setAvailability(editingVehicle.availability);
      setFobUsdInput(String(editingVehicle.fobUsd));
      setExteriorColor(editingVehicle.exteriorColor);
      setOverallGrade(
        (['5.0', '4.5', '4.0', '3.5', '3.0', 'R'].includes(editingVehicle.inspection.overallGrade)
          ? editingVehicle.inspection.overallGrade
          : '4.5') as '5.0' | '4.5' | '4.0' | '3.5' | '3.0' | 'R'
      );
      setExteriorGrade(editingVehicle.inspection.exteriorGrade);
      setInteriorGrade(editingVehicle.inspection.interiorGrade);
      setAuctionHouse(editingVehicle.inspection.auctionHouse);
      setLotNumber(editingVehicle.inspection.lotNumber);
      setOdometerVerified(editingVehicle.inspection.odometerVerified);
      setEngineCode(editingVehicle.engineSpecs.engineCode);
      setDisplacementCc(editingVehicle.engineSpecs.displacementCc);
      setFuel(editingVehicle.engineSpecs.fuel);
      setAspiration(editingVehicle.engineSpecs.aspiration);
      setHorsepowerPs(editingVehicle.engineSpecs.horsepowerPs);
      setTorqueNm(editingVehicle.engineSpecs.torqueNm);
      setTransmission(editingVehicle.engineSpecs.transmission);
      setDrivetrain(editingVehicle.engineSpecs.drivetrain);
      setLengthMm(editingVehicle.dimensions.lengthMm);
      setWidthMm(editingVehicle.dimensions.widthMm);
      setHeightMm(editingVehicle.dimensions.heightMm);
      setCurbWeightKg(editingVehicle.dimensions.curbWeightKg);
      const existingImgs =
        editingVehicle.images && editingVehicle.images.length > 0
          ? editingVehicle.images
          : editingVehicle.imageSrc
            ? [editingVehicle.imageSrc]
            : [];
      setUploadedImages(
        existingImgs.map((src, i) => ({
          id: `existing-${i}`,
          fileName: `photo-${i + 1}`,
          mimeType: 'image/jpeg',
          dataUrlOrUri: src,
          angleTag: 'Exterior 3/4',
          isPrimary: i === 0,
        }))
      );
    } else {
      hasAutoDetectedRef.current = false;
      setMake('');
      setModel('');
      setTrim('');
      setYear(2020);
      setChassisCode('');
      setMileageKm(0);
      setCategory('4x4 & SUV');
      setPortLocation('Yokohama Yard');
      setSteering('RHD');
      setAvailability('Ready for Export');
      setFobUsdInput('');
      setExteriorColor('');
      setOverallGrade('4.5');
      setExteriorGrade('4.5');
      setInteriorGrade('B');
      setAuctionHouse('USS Tokyo');
      setLotNumber('');
      setOdometerVerified(true);
      setEngineCode('');
      setDisplacementCc(2000);
      setFuel('Petrol');
      setAspiration('Naturally Aspirated');
      setHorsepowerPs(180);
      setTorqueNm(240);
      setTransmission('');
      setDrivetrain('');
      setLengthMm(4650);
      setWidthMm(1820);
      setHeightMm(1680);
      setCurbWeightKg(1650);
      setUploadedImages([]);
    }
  }, [isOpen, editingVehicle]);

  if (!isOpen) return null;

  const liveCbm = calculateVehicleCbm({lengthMm, widthMm, heightMm});

  const applyDetectedSpecs = (detected: DetectedVehicleSpecs) => {
    setMake(detected.make);
    setModel(detected.model);
    setTrim(detected.trim);
    setYear(detected.year);
    setChassisCode(detected.chassisCode);
    if (detected.mileageKm > 0) {
      setMileageKm(detected.mileageKm);
    }
    setCategory(detected.category);
    setSteering(detected.steering);
    setExteriorColor(detected.exteriorColor);
    setOverallGrade(detected.overallGrade);
    setExteriorGrade(detected.overallGrade);
    setEngineCode(detected.engineCode);
    setDisplacementCc(detected.displacementCc);
    setFuel(detected.fuel);
    setAspiration(detected.aspiration);
    setHorsepowerPs(detected.horsepowerPs);
    setTorqueNm(detected.torqueNm);
    setTransmission(detected.transmission);
    setDrivetrain(detected.drivetrain);
    setLengthMm(detected.lengthMm);
    setWidthMm(detected.widthMm);
    setHeightMm(detected.heightMm);
    setCurbWeightKg(detected.curbWeightKg);
  };

  const runAutoIdentification = async (imagesToInspect: LocalVehicleImage[]) => {
    if (!isAdmin || imagesToInspect.length === 0) return;

    setIdentifying(true);
    setIdentifyStatus({
      type: 'detecting',
      message: 'Identifying vehicle from uploaded photo and filling technical details...',
    });

    try {
      const payloadImages: Array<{mimeType: string; dataBase64: string}> = [];
      for (const img of imagesToInspect.slice(0, 3)) {
        if (img.inlineBase64 && img.inlineMime) {
          payloadImages.push({mimeType: img.inlineMime, dataBase64: img.inlineBase64});
        } else if (img.dataUrlOrUri.startsWith('data:image/')) {
          payloadImages.push({mimeType: img.mimeType || 'image/webp', dataBase64: img.dataUrlOrUri});
        } else {
          const fetched = await urlToBase64Image(img.dataUrlOrUri);
          if (fetched) payloadImages.push(fetched);
        }
      }

      if (payloadImages.length === 0) {
        throw new Error('Could not read uploaded image bytes for identification.');
      }

      const detected = await identifyVehicleFromImages(payloadImages);
      applyDetectedSpecs(detected);
      hasAutoDetectedRef.current = true;
      setIdentifyStatus({
        type: 'success',
        message: `Detected ${detected.year} ${detected.make} ${detected.model} (${detected.trim} · ${detected.chassisCode}). Details auto-filled — enter your FOB Price (USD) and edit any details if needed.`,
      });
      if (!fobUsdInput) {
        window.setTimeout(() => fobInputRef.current?.focus(), 80);
      }
    } catch (err) {
      setIdentifyStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to identify car from photo. You can still enter the details manually.',
      });
    } finally {
      setIdentifying(false);
    }
  };

  const processFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) return;

    const newEntries: LocalVehicleImage[] = [];
    for (const file of validFiles) {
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
            // Keep compressed data URL fallback if upload endpoint is unavailable
          }
        }
        newEntries.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          mimeType: 'image/webp',
          dataUrlOrUri: finalUrl,
          inlineBase64: compressed,
          inlineMime: 'image/webp',
          angleTag: 'Exterior 3/4',
          isPrimary: false,
        });
      } catch {
        setValidationErrors((prev) => [...prev, `Failed to process image ${file.name}.`]);
      }
    }

    if (newEntries.length === 0) return;

    let combinedForDetection: LocalVehicleImage[] = [];
    setUploadedImages((prev) => {
      const hasPrimary = prev.some((p) => p.isPrimary);
      const tagged = newEntries.map((entry, idx) => ({
        ...entry,
        isPrimary: !hasPrimary && idx === 0,
      }));
      const next = [...prev, ...tagged];
      combinedForDetection = next;
      return next;
    });

    // Automatically identify vehicle when first photo(s) are uploaded for a new car
    if (isAdmin && !hasAutoDetectedRef.current && !editingVehicle) {
      void runAutoIdentification(combinedForDetection.length > 0 ? combinedForDetection : newEntries);
    }
  };

  const handleSetPrimaryImage = (imgId: string) => {
    setUploadedImages((prev) =>
      prev.map((img) => ({...img, isPrimary: img.id === imgId}))
    );
  };

  const handleChangeAngleTag = (imgId: string, angleTag: VehicleImageAsset['angleTag']) => {
    setUploadedImages((prev) =>
      prev.map((img) => (img.id === imgId ? {...img, angleTag} : img))
    );
  };

  const handleRemoveImage = (imgId: string) => {
    setUploadedImages((prev) => {
      const next = prev.filter((img) => img.id !== imgId);
      if (next.length > 0 && !next.some((img) => img.isPrimary)) {
        next[0] = {...next[0], isPrimary: true};
      }
      return next;
    });
  };

  const getBlueprintFallback = (cat: VehicleCategory): BlueprintVariant => {
    if (cat === '4x4 & SUV' || cat === 'Commercial') return 'suv-prado';
    if (cat === 'Kei & Compact') return 'kei-jimny';
    return 'sedan-wrx';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericFob = Number(fobUsdInput);
    const errors = validateVehicleInput({
      make,
      model,
      year,
      chassisCode,
      mileageKm,
      fobUsd: Number.isFinite(numericFob) ? numericFob : 0,
      engineSpecs: {
        engineCode,
        displacementCc,
        fuel,
        aspiration,
        horsepowerPs,
        torqueNm,
        transmission,
        drivetrain,
      },
      dimensions: {
        lengthMm,
        widthMm,
        heightMm,
        curbWeightKg,
      },
    });

    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);

    const primaryImg = uploadedImages.find((img) => img.isPrimary) ?? uploadedImages[0];
    const orderedImages = primaryImg
      ? [primaryImg.dataUrlOrUri, ...uploadedImages.filter((i) => i.id !== primaryImg.id).map((i) => i.dataUrlOrUri)]
      : undefined;

    const newVehicle: VehicleItem = {
      id: editingVehicle?.id || `veh-${Date.now().toString(36)}`,
      kind: 'vehicle',
      make: make.trim(),
      model: model.trim(),
      trim: trim.trim() || 'Base Spec',
      year: Number(year),
      chassisCode: chassisCode.trim().toUpperCase(),
      engineCode: engineCode.trim().toUpperCase(),
      displacementCc: Number(displacementCc),
      mileageKm: Number(mileageKm),
      transmission: transmission.trim() || 'Automatic',
      drivetrain: drivetrain.trim() || 'AWD',
      fuel,
      engineSpecs: {
        engineCode: engineCode.trim().toUpperCase(),
        displacementCc: Number(displacementCc),
        fuel,
        aspiration,
        horsepowerPs: Number(horsepowerPs),
        torqueNm: Number(torqueNm),
        transmission: transmission.trim() || 'Automatic',
        drivetrain: drivetrain.trim() || 'AWD',
      },
      dimensions: {
        lengthMm: Number(lengthMm),
        widthMm: Number(widthMm),
        heightMm: Number(heightMm),
        curbWeightKg: Number(curbWeightKg),
      },
      steering,
      exteriorColor: exteriorColor.trim() || 'Factory Paint',
      category,
      portLocation,
      availability,
      fobUsd: numericFob,
      depositUsd: Math.max(1000, Math.round(numericFob * 0.05)),
      imageSrc: primaryImg?.dataUrlOrUri ?? editingVehicle?.imageSrc,
      images: orderedImages ?? editingVehicle?.images,
      blueprintVariant: editingVehicle?.blueprintVariant || getBlueprintFallback(category),
      inspection: {
        auctionHouse: auctionHouse.trim() || 'USS Tokyo',
        lotNumber: lotNumber.trim() || '1001',
        exteriorGrade,
        interiorGrade,
        overallGrade,
        frameCondition:
          editingVehicle?.inspection.frameCondition ||
          'Inspected chassis rails, zero unverified structural repair',
        odometerVerified,
        shakenRemaining: editingVehicle?.inspection.shakenRemaining || 'Export Deregistered',
        inspectorNotes:
          editingVehicle?.inspection.inspectorNotes ||
          `${horsepowerPs} PS ${engineCode} (${aspiration}), ${lengthMm}×${widthMm}×${heightMm} mm (${liveCbm.toFixed(1)} m³).`,
        panelMarks: editingVehicle?.inspection.panelMarks || {
          frontBumper: 'A1',
          hood: 'Clean',
          leftSide: 'Clean',
          rightSide: 'Clean',
          roof: 'Clean',
          rearQuarter: 'Clean',
        },
      },
    };

    onAddVehicleToCatalog(newVehicle);
    setUploadedImages([]);
    onClose();
  };

  const handleCopySchema = () => {
    navigator.clipboard?.writeText(JSON.stringify(VEHICLE_INVENTORY_JSON_SCHEMA, null, 2));
    setCopiedSchema(true);
    window.setTimeout(() => setCopiedSchema(false), 2000);
  };

  const inputCls =
    'h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100D1B] px-3 text-sm text-[#141619] dark:text-slate-100 placeholder:text-slate-400';
  const selectCls =
    'h-10 w-full rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#100D1B] px-3 text-sm text-[#141619] dark:text-slate-100';
  const labelCls = 'block text-xs font-medium text-[#141619] dark:text-slate-200 mb-1';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inv-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] dark:border-[#322952] bg-white dark:bg-[#151123] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E0] dark:border-[#2C2446] bg-white dark:bg-[#0F0C1A] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#5A606A] dark:text-purple-300/80">
              Photo-First Vehicle Inventory System
            </p>
            <h2 id="inv-manager-title" className="font-display text-xl font-bold text-[#141619] dark:text-white">
              {editingVehicle
                ? `Edit ${editingVehicle.year} ${editingVehicle.make} ${editingVehicle.model}`
                : 'Upload Car Photo → Auto-Fill Specs & Set Price'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-[#F7F7F5] dark:bg-[#1A152C] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`h-8 rounded px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'form'
                    ? 'bg-[#141619] dark:bg-[#6D28D9] text-white'
                    : 'text-[#5A606A] dark:text-slate-300 hover:text-[#141619] dark:hover:text-white'
                }`}
              >
                Add Vehicle
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('schema')}
                className={`h-8 rounded px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'schema'
                    ? 'bg-[#141619] dark:bg-[#6D28D9] text-white'
                    : 'text-[#5A606A] dark:text-slate-300 hover:text-[#141619] dark:hover:text-white'
                }`}
              >
                JSON Schema
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close inventory manager"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] dark:border-[#2E2748] text-[#5A606A] dark:text-slate-300 hover:bg-[#F7F7F5] dark:hover:bg-[#1D1730] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'schema' ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#141619] dark:text-white">
                  VehicleInventoryRecord Schema (Draft 2020-12)
                </h3>
                <p className="text-sm text-[#5A606A] dark:text-slate-400">
                  Enforces make, model, year, mileage, auction grading, engine specifications, shipping dimensions/weight, and multi-image metadata.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySchema}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-[#F7F7F5] dark:bg-[#1D1730] px-3.5 text-xs font-medium text-[#141619] dark:text-white cursor-pointer"
              >
                {copiedSchema ? <Check className="h-3.5 w-3.5 text-[#C83228]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSchema ? 'Copied Schema' : 'Copy JSON Schema'}
              </button>
            </div>

            <pre className="overflow-x-auto rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-[#141619] dark:bg-[#09080F] p-5 font-mono text-xs leading-relaxed text-zinc-200">
              {JSON.stringify(VEHICLE_INVENTORY_JSON_SCHEMA, null, 2)}
            </pre>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6" noValidate>
            {validationErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-md border border-[#C83228]/50 bg-[#C83228]/10 p-4 text-xs text-[#C83228] dark:text-red-300"
              >
                <p className="font-semibold mb-1">Please complete or review the following fields:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {validationErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Section 01: Multi-Image Upload & Automatic Car Identification */}
            <div className="rounded-lg border border-[#6D28D9]/30 bg-[#FAF9FE] dark:bg-[#1A142B] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#6D28D9]/20 pb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#141619] dark:text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#6D28D9] dark:text-purple-400" aria-hidden="true" />
                    <span>01. Upload Car Photos (Auto-Detects Car &amp; Fills All Specs)</span>
                  </h3>
                  <p className="text-xs text-[#5A606A] dark:text-slate-300 mt-0.5">
                    Drop a photo of the vehicle — the system identifies the make, model, year, chassis, engine, and dimensions automatically.
                  </p>
                </div>

                {uploadedImages.length > 0 && isAdmin && (
                  <button
                    type="button"
                    disabled={identifying}
                    onClick={() => void runAutoIdentification(uploadedImages)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#6D28D9] px-3.5 text-xs font-semibold text-white hover:bg-[#7C3AED] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {identifying ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{identifying ? 'Detecting Car...' : 'Re-Detect Car from Photo'}</span>
                  </button>
                )}
              </div>

              {identifyStatus.type !== 'idle' && (
                <div
                  role="status"
                  className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                    identifyStatus.type === 'detecting'
                      ? 'border-[#6D28D9]/40 bg-[#6D28D9]/10 text-[#4C1D95] dark:text-purple-200'
                      : identifyStatus.type === 'success'
                        ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                        : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {identifyStatus.type === 'detecting' && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin mt-0.5" aria-hidden="true" />
                  )}
                  <span>{identifyStatus.message}</span>
                </div>
              )}

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void processFiles(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#6D28D9] bg-[#6D28D9]/10'
                    : 'border-[#D4D0E8] dark:border-[#3A305E] bg-white dark:bg-[#110E1D] hover:border-[#6D28D9]'
                }`}
              >
                <Upload className="h-6 w-6 text-[#6D28D9] dark:text-purple-400 mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-[#141619] dark:text-white">
                  Drop vehicle photos or auction sheet scans here
                </p>
                <p className="mt-1 text-xs text-[#5A606A] dark:text-slate-400">
                  JPG, PNG, or WebP · Automatically detects car details upon upload
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => void processFiles(e.target.files)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-md border border-[#6D28D9]/40 bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#7C3AED] cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  Select Car Photos
                </button>
              </div>

              {uploadedImages.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedImages.map((img) => (
                    <div
                      key={img.id}
                      className="flex flex-col overflow-hidden rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#110E1D]"
                    >
                      <div className="relative aspect-[4/3] bg-[#EEEEEC] dark:bg-[#09080F]">
                        <img
                          src={img.dataUrlOrUri}
                          alt={img.fileName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] text-[#5A606A] dark:text-slate-400">
                            {img.fileName}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${img.fileName}`}
                            onClick={() => handleRemoveImage(img.id)}
                            className="text-zinc-400 hover:text-[#C83228] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <select
                            aria-label="Photo angle"
                            value={img.angleTag}
                            onChange={(e) =>
                              handleChangeAngleTag(img.id, e.target.value as VehicleImageAsset['angleTag'])
                            }
                            className="h-8 rounded border border-[#E4E4E0] dark:border-[#2E2748] bg-[#F7F7F5] dark:bg-[#19142B] px-2 text-xs text-[#141619] dark:text-slate-100"
                          >
                            {ANGLE_TAGS.map((tag) => (
                              <option key={tag} value={tag}>
                                {tag}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleSetPrimaryImage(img.id)}
                            className={`h-8 rounded px-2.5 text-xs font-medium cursor-pointer ${
                              img.isPrimary
                                ? 'bg-[#141619] dark:bg-[#6D28D9] text-white'
                                : 'border border-[#E4E4E0] dark:border-[#2E2748] text-[#5A606A] dark:text-slate-300 hover:text-[#141619]'
                            }`}
                          >
                            {img.isPrimary ? 'Primary' : 'Set Cover'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 02: Admin Price & Yard Input */}
            <div className="rounded-lg border border-[#C83228]/35 bg-[#FFFBFB] dark:bg-[#1C1222] p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-[#141619] dark:text-white border-b border-[#E4E4E0] dark:border-[#2E2748] pb-2 mb-4">
                02. Admin Pricing &amp; Export Yard (Set by Admin)
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelCls}>FOB Price (USD) *</label>
                  <input
                    ref={fobInputRef}
                    type="number"
                    min={500}
                    placeholder="e.g. 24500"
                    value={fobUsdInput}
                    onChange={(e) => setFobUsdInput(e.target.value)}
                    className={`${inputCls} border-[#C83228]/60 dark:border-purple-500/60 font-mono font-semibold tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Mileage (km)</label>
                  <input
                    type="number"
                    value={mileageKm}
                    onChange={(e) => setMileageKm(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Port Yard</label>
                  <select
                    value={portLocation}
                    onChange={(e) => setPortLocation(e.target.value as typeof portLocation)}
                    className={selectCls}
                  >
                    <option value="Yokohama Yard">Yokohama Yard</option>
                    <option value="Kobe Yard">Kobe Yard</option>
                    <option value="Nagoya Hub">Nagoya Hub</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Availability Status</label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as 'Ready for Export' | 'Auction Clearing')}
                    className={selectCls}
                  >
                    <option value="Ready for Export">Ready for Export</option>
                    <option value="Auction Clearing">Auction Clearing</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 03: Auto-Detected Vehicle Identity (Editable by Admin) */}
            <div>
              <h3 className="font-display text-sm font-semibold text-[#141619] dark:text-white border-b border-[#E4E4E0] dark:border-[#2E2748] pb-2 mb-4">
                03. Vehicle Identity &amp; Trim (Auto-Filled · Editable by Admin)
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelCls}>Make</label>
                  <input
                    type="text"
                    placeholder="e.g. Toyota"
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Model</label>
                  <input
                    type="text"
                    placeholder="e.g. Land Cruiser Prado"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Trim / Grade</label>
                  <input
                    type="text"
                    placeholder="e.g. TX-L Package"
                    value={trim}
                    onChange={(e) => setTrim(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Model Year</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Chassis Code</label>
                  <input
                    type="text"
                    placeholder="e.g. GDJ150W"
                    value={chassisCode}
                    onChange={(e) => setChassisCode(e.target.value)}
                    className={`${inputCls} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as VehicleCategory)}
                    className={selectCls}
                  >
                    <option value="Performance">Performance</option>
                    <option value="4x4 & SUV">4x4 &amp; SUV</option>
                    <option value="Luxury & Executive">Luxury &amp; Executive</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Kei & Compact">Kei &amp; Compact</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Steering</label>
                  <select
                    value={steering}
                    onChange={(e) => setSteering(e.target.value as 'RHD' | 'LHD')}
                    className={`${selectCls} font-mono`}
                  >
                    <option value="RHD">RHD</option>
                    <option value="LHD">LHD</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Paint / Color</label>
                  <input
                    type="text"
                    placeholder="e.g. Pearl White"
                    value={exteriorColor}
                    onChange={(e) => setExteriorColor(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Section 04: Auction Grading */}
            <div>
              <h3 className="font-display text-sm font-semibold text-[#141619] dark:text-white border-b border-[#E4E4E0] dark:border-[#2E2748] pb-2 mb-4">
                04. Auction Grading &amp; Inspection
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelCls}>Overall Grade</label>
                  <select
                    value={overallGrade}
                    onChange={(e) => setOverallGrade(e.target.value as typeof overallGrade)}
                    className={`${selectCls} font-mono`}
                  >
                    {['5.0', '4.5', '4.0', '3.5', '3.0', 'R'].map((g) => (
                      <option key={g} value={g}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Exterior / Interior</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label="Exterior grade"
                      value={exteriorGrade}
                      onChange={(e) => setExteriorGrade(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                    <input
                      type="text"
                      aria-label="Interior grade"
                      value={interiorGrade}
                      onChange={(e) => setInteriorGrade(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Auction House</label>
                  <input
                    type="text"
                    value={auctionHouse}
                    onChange={(e) => setAuctionHouse(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Lot Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 50921"
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <div className="mt-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141619] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={odometerVerified}
                    onChange={(e) => setOdometerVerified(e.target.checked)}
                    className="h-4 w-4 accent-[#6D28D9]"
                  />
                  JEVIC / Auction Odometer Verified
                </label>
              </div>
            </div>

            {/* Section 05: Engine Specs & Shipping Dimensions */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#141619] dark:text-white border-b border-[#E4E4E0] dark:border-[#2E2748] pb-2 mb-4">
                  05. Engine &amp; Drivetrain Specs
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Engine Code</label>
                    <input
                      type="text"
                      placeholder="e.g. 1GD-FTV"
                      value={engineCode}
                      onChange={(e) => setEngineCode(e.target.value)}
                      className={`${inputCls} font-mono uppercase`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Displacement (cc)</label>
                    <input
                      type="number"
                      value={displacementCc}
                      onChange={(e) => setDisplacementCc(Number(e.target.value))}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Fuel Type</label>
                    <select
                      value={fuel}
                      onChange={(e) => setFuel(e.target.value as typeof fuel)}
                      className={selectCls}
                    >
                      <option value="Petrol">Petrol</option>
                      <option value="Petrol Turbo">Petrol Turbo</option>
                      <option value="Diesel">Diesel</option>
                      <option value="Diesel Turbo">Diesel Turbo</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Diesel Plug-in Hybrid">Diesel Plug-in Hybrid</option>
                      <option value="Electric">Electric</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Aspiration</label>
                    <select
                      value={aspiration}
                      onChange={(e) => setAspiration(e.target.value as typeof aspiration)}
                      className={selectCls}
                    >
                      <option value="Naturally Aspirated">Naturally Aspirated</option>
                      <option value="Single Turbo">Single Turbo</option>
                      <option value="Twin Turbo">Twin Turbo</option>
                      <option value="Supercharged">Supercharged</option>
                      <option value="Dual-Motor AWD">Dual-Motor AWD</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Output (PS / Nm)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        aria-label="Horsepower PS"
                        value={horsepowerPs}
                        onChange={(e) => setHorsepowerPs(Number(e.target.value))}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                      <input
                        type="number"
                        aria-label="Torque Nm"
                        value={torqueNm}
                        onChange={(e) => setTorqueNm(Number(e.target.value))}
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Transmission</label>
                    <input
                      type="text"
                      placeholder="e.g. 6-Speed Automatic"
                      value={transmission}
                      onChange={(e) => setTransmission(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Drivetrain</label>
                    <input
                      type="text"
                      placeholder="e.g. Full-Time 4WD"
                      value={drivetrain}
                      onChange={(e) => setDrivetrain(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between border-b border-[#E4E4E0] dark:border-[#2E2748] pb-2 mb-4">
                  <h3 className="font-display text-sm font-semibold text-[#141619] dark:text-white">
                    06. Shipping Dimensions &amp; Weight
                  </h3>
                  <span className="font-mono text-xs text-[#C83228] dark:text-purple-300 tabular-nums">
                    Volume: {liveCbm.toFixed(2)} m³
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Length (mm)</label>
                    <input
                      type="number"
                      value={lengthMm}
                      onChange={(e) => setLengthMm(Number(e.target.value))}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Width (mm)</label>
                    <input
                      type="number"
                      value={widthMm}
                      onChange={(e) => setWidthMm(Number(e.target.value))}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Height (mm)</label>
                    <input
                      type="number"
                      value={heightMm}
                      onChange={(e) => setHeightMm(Number(e.target.value))}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Curb Weight (kg)</label>
                    <input
                      type="number"
                      value={curbWeightKg}
                      onChange={(e) => setCurbWeightKg(Number(e.target.value))}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E4E4E0] dark:border-[#2E2748] pt-5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-md border border-[#E4E4E0] dark:border-[#2E2748] bg-white dark:bg-[#1A152C] px-5 text-sm font-medium text-[#141619] dark:text-white hover:bg-[#F7F7F5] dark:hover:bg-[#241D3D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 rounded-md bg-[#C83228] px-6 text-sm font-semibold text-white hover:bg-[#AE2920] cursor-pointer"
              >
                {editingVehicle ? 'Save Vehicle Changes' : 'Publish Vehicle to Catalog'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
