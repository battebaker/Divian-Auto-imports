import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, ImagePlus, Trash2, Upload, X} from 'lucide-react';
import {
  validateVehicleInput,
  VEHICLE_INVENTORY_JSON_SCHEMA,
  VehicleImageAsset,
} from '../schemas/vehicleInventorySchema';
import {BlueprintVariant, VehicleCategory, VehicleItem} from '../types/catalog';
import {uploadAdminMediaFile} from '../utils/adminApi';
import {compressImageFile} from '../utils/imageCompress';
import {calculateVehicleCbm} from '../utils/shippingCalculator';

interface InventoryManagerModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  editingVehicle?: VehicleItem | null;
  onClose: () => void;
  onAddVehicleToCatalog: (vehicle: VehicleItem) => void;
}

const ANGLE_TAGS: VehicleImageAsset['angleTag'][] = [
  'Exterior 3/4',
  'Interior',
  'Engine Bay',
  'Auction Sheet',
  'Underbody',
];

export const InventoryManagerModal: React.FC<InventoryManagerModalProps> = ({
  isOpen,
  isAdmin = false,
  editingVehicle = null,
  onClose,
  onAddVehicleToCatalog,
}) => {
  const [activeTab, setActiveTab] = useState<'form' | 'schema'>('form');
  const [copiedSchema, setCopiedSchema] = useState(false);

  // Form state matching VehicleInventoryRecord schema
  const [make, setMake] = useState('Toyota');
  const [model, setModel] = useState('Supra RZ');
  const [trim, setTrim] = useState('SZ-R / 6MT');
  const [year, setYear] = useState(1998);
  const [chassisCode, setChassisCode] = useState('JZA80-0041920');
  const [mileageKm, setMileageKm] = useState(64200);
  const [category, setCategory] = useState<VehicleCategory>('Performance');
  const [portLocation, setPortLocation] = useState<'Yokohama Yard' | 'Kobe Yard' | 'Nagoya Hub'>('Yokohama Yard');
  const [steering, setSteering] = useState<'RHD' | 'LHD'>('RHD');
  const [availability, setAvailability] = useState<'Ready for Export' | 'Auction Clearing'>('Ready for Export');
  const [fobUsd, setFobUsd] = useState(46500);
  const [exteriorColor, setExteriorColor] = useState('Super White II (040)');

  // Auction Grade
  const [overallGrade, setOverallGrade] = useState<'5.0' | '4.5' | '4.0' | '3.5' | '3.0' | 'R'>('4.5');
  const [exteriorGrade, setExteriorGrade] = useState('4.5');
  const [interiorGrade, setInteriorGrade] = useState('B');
  const [auctionHouse, setAuctionHouse] = useState('USS Tokyo');
  const [lotNumber, setLotNumber] = useState('50921');
  const [odometerVerified, setOdometerVerified] = useState(true);

  // Engine Specs
  const [engineCode, setEngineCode] = useState('2JZ-GTE');
  const [displacementCc, setDisplacementCc] = useState(2997);
  const [fuel, setFuel] = useState<'Petrol' | 'Petrol Turbo' | 'Diesel' | 'Diesel Turbo' | 'Hybrid' | 'Diesel Plug-in Hybrid' | 'Electric'>('Petrol Turbo');
  const [aspiration, setAspiration] = useState<'Naturally Aspirated' | 'Single Turbo' | 'Twin Turbo' | 'Supercharged' | 'Dual-Motor AWD'>('Twin Turbo');
  const [horsepowerPs, setHorsepowerPs] = useState(280);
  const [torqueNm, setTorqueNm] = useState(451);
  const [transmission, setTransmission] = useState('6-Speed Manual (V160)');
  const [drivetrain, setDrivetrain] = useState('RWD Torsen LSD');

  // Dimensions & Weight
  const [lengthMm, setLengthMm] = useState(4520);
  const [widthMm, setWidthMm] = useState(1810);
  const [heightMm, setHeightMm] = useState(1275);
  const [curbWeightKg, setCurbWeightKg] = useState(1510);

  // Multi-image upload state
  const [uploadedImages, setUploadedImages] = useState<VehicleImageAsset[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationErrors([]);
    setActiveTab('form');
    if (editingVehicle) {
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
      setFobUsd(editingVehicle.fobUsd);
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
      setUploadedImages([]);
      setSteering('RHD');
      setAvailability('Ready for Export');
    }
  }, [isOpen, editingVehicle]);

  if (!isOpen) return null;

  const liveCbm = calculateVehicleCbm({lengthMm, widthMm, heightMm});

  const processFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach(async (file) => {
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
        setUploadedImages((prev) => {
          const isFirst = prev.length === 0;
          return [
            ...prev,
            {
              id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              fileName: file.name,
              mimeType: file.type,
              dataUrlOrUri: finalUrl,
              angleTag: 'Exterior 3/4',
              isPrimary: isFirst,
            },
          ];
        });
      } catch {
        setValidationErrors((prev) => [...prev, `Failed to process image ${file.name}.`]);
      }
    });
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
    const errors = validateVehicleInput({
      make,
      model,
      year,
      chassisCode,
      mileageKm,
      fobUsd,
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
      transmission: transmission.trim(),
      drivetrain: drivetrain.trim(),
      fuel,
      engineSpecs: {
        engineCode: engineCode.trim().toUpperCase(),
        displacementCc: Number(displacementCc),
        fuel,
        aspiration,
        horsepowerPs: Number(horsepowerPs),
        torqueNm: Number(torqueNm),
        transmission: transmission.trim(),
        drivetrain: drivetrain.trim(),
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
      fobUsd: Number(fobUsd),
      depositUsd: Math.max(1000, Math.round(Number(fobUsd) * 0.05)),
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
          `${horsepowerPs} PS ${engineCode} (${aspiration}), ${lengthMm}×${widthMm}×${heightMm} mm (${liveCbm} m³).`,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inv-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#E4E4E0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E0] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#5A606A]">
              Vehicle Inventory Management System
            </p>
            <h2 id="inv-manager-title" className="font-display text-xl font-bold text-[#141619]">
              {editingVehicle
                ? `Edit ${editingVehicle.year} ${editingVehicle.make} ${editingVehicle.model}`
                : 'Add Stock Unit & Inspect Data Schema'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-md border border-[#E4E4E0] bg-[#F7F7F5] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`h-8 rounded px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'form' ? 'bg-[#141619] text-white' : 'text-[#5A606A] hover:text-[#141619]'
                }`}
              >
                Add Vehicle
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('schema')}
                className={`h-8 rounded px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'schema' ? 'bg-[#141619] text-white' : 'text-[#5A606A] hover:text-[#141619]'
                }`}
              >
                JSON Schema
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close inventory manager"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E4E0] text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] cursor-pointer"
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
                <h3 className="font-display text-base font-semibold text-[#141619]">
                  VehicleInventoryRecord Schema (Draft 2020-12)
                </h3>
                <p className="text-sm text-[#5A606A]">
                  Enforces make, model, year, mileage, auction grading, engine specifications, shipping dimensions/weight, and multi-image metadata.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySchema}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E4E4E0] bg-[#F7F7F5] px-3.5 text-xs font-medium text-[#141619] hover:bg-[#EEEEEC] cursor-pointer"
              >
                {copiedSchema ? <Check className="h-3.5 w-3.5 text-[#C83228]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSchema ? 'Copied Schema' : 'Copy JSON Schema'}
              </button>
            </div>

            <pre className="overflow-x-auto rounded-md border border-[#E4E4E0] bg-[#141619] p-5 font-mono text-xs leading-relaxed text-zinc-200">
              {JSON.stringify(VEHICLE_INVENTORY_JSON_SCHEMA, null, 2)}
            </pre>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6" noValidate>
            {validationErrors.length > 0 && (
              <div role="alert" className="rounded-md border border-[#C83228]/40 bg-[#C83228]/5 p-4 text-xs text-[#C83228]">
                <p className="font-semibold mb-1">Please review the following fields:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {validationErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Section 1: Core Identity & Pricing */}
            <div>
              <h3 className="font-display text-sm font-semibold text-[#141619] border-b border-[#E4E4E0] pb-2 mb-4">
                01. Vehicle Identity, Mileage &amp; Yard Location
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Make</label>
                  <input
                    type="text"
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Model</label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Trim / Grade</label>
                  <input
                    type="text"
                    value={trim}
                    onChange={(e) => setTrim(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Model Year</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Chassis Code</label>
                  <input
                    type="text"
                    value={chassisCode}
                    onChange={(e) => setChassisCode(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Mileage (km)</label>
                  <input
                    type="number"
                    value={mileageKm}
                    onChange={(e) => setMileageKm(Number(e.target.value))}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Port Location</label>
                  <select
                    value={portLocation}
                    onChange={(e) => setPortLocation(e.target.value as typeof portLocation)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm"
                  >
                    <option value="Yokohama Yard">Yokohama Yard</option>
                    <option value="Kobe Yard">Kobe Yard</option>
                    <option value="Nagoya Hub">Nagoya Hub</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">FOB Price (USD)</label>
                  <input
                    type="number"
                    value={fobUsd}
                    onChange={(e) => setFobUsd(Number(e.target.value))}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Auction Grade */}
            <div>
              <h3 className="font-display text-sm font-semibold text-[#141619] border-b border-[#E4E4E0] pb-2 mb-4">
                02. Auction Grading &amp; Inspection
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Overall Grade</label>
                  <select
                    value={overallGrade}
                    onChange={(e) => setOverallGrade(e.target.value as typeof overallGrade)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 font-mono text-sm"
                  >
                    {['5.0', '4.5', '4.0', '3.5', '3.0', 'R'].map((g) => (
                      <option key={g} value={g}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Exterior / Interior</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label="Exterior grade"
                      value={exteriorGrade}
                      onChange={(e) => setExteriorGrade(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-2.5 font-mono text-sm"
                    />
                    <input
                      type="text"
                      aria-label="Interior grade"
                      value={interiorGrade}
                      onChange={(e) => setInteriorGrade(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-2.5 font-mono text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Auction House</label>
                  <input
                    type="text"
                    value={auctionHouse}
                    onChange={(e) => setAuctionHouse(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Lot Number</label>
                  <input
                    type="text"
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#141619] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as VehicleCategory)}
                    className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm"
                  >
                    <option value="Performance">Performance</option>
                    <option value="4x4 & SUV">4x4 &amp; SUV</option>
                    <option value="Luxury & Executive">Luxury &amp; Executive</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Kei & Compact">Kei &amp; Compact</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141619] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={odometerVerified}
                    onChange={(e) => setOdometerVerified(e.target.checked)}
                    className="h-4 w-4 accent-[#C83228]"
                  />
                  JEVIC / Auction Odometer Verified
                </label>
                <div className="flex items-center gap-2">
                  <label htmlFor="steering-side" className="text-xs font-medium text-[#141619]">
                    Drive:
                  </label>
                  <select
                    id="steering-side"
                    value={steering}
                    onChange={(e) => setSteering(e.target.value as 'RHD' | 'LHD')}
                    className="h-8 rounded-md border border-[#E4E4E0] bg-white px-2 text-xs font-mono"
                  >
                    <option value="RHD">RHD</option>
                    <option value="LHD">LHD</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="avail-status" className="text-xs font-medium text-[#141619]">
                    Status:
                  </label>
                  <select
                    id="avail-status"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as 'Ready for Export' | 'Auction Clearing')}
                    className="h-8 rounded-md border border-[#E4E4E0] bg-white px-2 text-xs"
                  >
                    <option value="Ready for Export">Ready for Export</option>
                    <option value="Auction Clearing">Auction Clearing</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="ext-color" className="text-xs font-medium text-[#141619]">
                    Paint Code / Color:
                  </label>
                  <input
                    id="ext-color"
                    type="text"
                    value={exteriorColor}
                    onChange={(e) => setExteriorColor(e.target.value)}
                    className="h-8 rounded-md border border-[#E4E4E0] px-2.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Engine Specs & Shipping Dimensions */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#141619] border-b border-[#E4E4E0] pb-2 mb-4">
                  03. Engine &amp; Drivetrain Specs
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Engine Code</label>
                    <input
                      type="text"
                      value={engineCode}
                      onChange={(e) => setEngineCode(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Displacement (cc)</label>
                    <input
                      type="number"
                      value={displacementCc}
                      onChange={(e) => setDisplacementCc(Number(e.target.value))}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Fuel Type</label>
                    <select
                      value={fuel}
                      onChange={(e) => setFuel(e.target.value as typeof fuel)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm"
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
                    <label className="block text-xs font-medium text-[#141619] mb-1">Aspiration</label>
                    <select
                      value={aspiration}
                      onChange={(e) => setAspiration(e.target.value as typeof aspiration)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] bg-white px-3 text-sm"
                    >
                      <option value="Naturally Aspirated">Naturally Aspirated</option>
                      <option value="Single Turbo">Single Turbo</option>
                      <option value="Twin Turbo">Twin Turbo</option>
                      <option value="Supercharged">Supercharged</option>
                      <option value="Dual-Motor AWD">Dual-Motor AWD</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Output (PS / Nm)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        aria-label="Horsepower PS"
                        value={horsepowerPs}
                        onChange={(e) => setHorsepowerPs(Number(e.target.value))}
                        className="h-10 w-full rounded-md border border-[#E4E4E0] px-2.5 font-mono text-sm tabular-nums"
                      />
                      <input
                        type="number"
                        aria-label="Torque Nm"
                        value={torqueNm}
                        onChange={(e) => setTorqueNm(Number(e.target.value))}
                        className="h-10 w-full rounded-md border border-[#E4E4E0] px-2.5 font-mono text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Transmission</label>
                    <input
                      type="text"
                      value={transmission}
                      onChange={(e) => setTransmission(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-[#141619] mb-1">Drivetrain</label>
                    <input
                      type="text"
                      value={drivetrain}
                      onChange={(e) => setDrivetrain(e.target.value)}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between border-b border-[#E4E4E0] pb-2 mb-4">
                  <h3 className="font-display text-sm font-semibold text-[#141619]">
                    04. Shipping Dimensions &amp; Weight
                  </h3>
                  <span className="font-mono text-xs text-[#C83228] tabular-nums">
                    Volume: {liveCbm.toFixed(2)} m³
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Length (mm)</label>
                    <input
                      type="number"
                      value={lengthMm}
                      onChange={(e) => setLengthMm(Number(e.target.value))}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Width (mm)</label>
                    <input
                      type="number"
                      value={widthMm}
                      onChange={(e) => setWidthMm(Number(e.target.value))}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Height (mm)</label>
                    <input
                      type="number"
                      value={heightMm}
                      onChange={(e) => setHeightMm(Number(e.target.value))}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#141619] mb-1">Curb Weight (kg)</label>
                    <input
                      type="number"
                      value={curbWeightKg}
                      onChange={(e) => setCurbWeightKg(Number(e.target.value))}
                      className="h-10 w-full rounded-md border border-[#E4E4E0] px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4: Multi-Image Upload */}
            <div>
              <h3 className="font-display text-sm font-semibold text-[#141619] border-b border-[#E4E4E0] pb-2 mb-4">
                05. Vehicle Photography &amp; Auction Sheet Upload
              </h3>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  processFiles(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#C83228] bg-[#C83228]/5'
                    : 'border-[#E4E4E0] bg-[#F7F7F5] hover:border-zinc-400'
                }`}
              >
                <Upload className="h-6 w-6 text-[#5A606A] mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-[#141619]">
                  Drop vehicle photos or auction sheet scans here
                </p>
                <p className="mt-1 text-xs text-[#5A606A]">
                  Supports JPG, PNG, or WebP · Multi-file upload with primary cover selection
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => processFiles(e.target.files)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-md border border-[#E4E4E0] bg-white px-4 text-xs font-medium text-[#141619] hover:bg-zinc-50 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  Select Image Files
                </button>
              </div>

              {uploadedImages.length > 0 && (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedImages.map((img) => (
                    <div
                      key={img.id}
                      className="flex flex-col overflow-hidden rounded-md border border-[#E4E4E0] bg-white"
                    >
                      <div className="relative aspect-[4/3] bg-[#EEEEEC]">
                        <img
                          src={img.dataUrlOrUri}
                          alt={img.fileName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] text-[#5A606A]">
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
                            className="h-8 rounded border border-[#E4E4E0] bg-[#F7F7F5] px-2 text-xs text-[#141619]"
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
                                ? 'bg-[#141619] text-white'
                                : 'border border-[#E4E4E0] text-[#5A606A] hover:text-[#141619]'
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

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E4E4E0] pt-5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-md border border-[#E4E4E0] bg-white px-5 text-sm font-medium text-[#141619] hover:bg-[#F7F7F5] cursor-pointer"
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
