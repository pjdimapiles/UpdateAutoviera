import React, { useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import {
  AuthSession,
  BodyType,
  Dealer,
  SellerType,
  VehicleCondition,
  VehicleListing,
} from '../types/marketplace';
import { formatFileSize, MAX_IMAGES_PER_LISTING, optimizeUploadedImage } from '../utils/imageOptimizer';
import { parseSellerVideoUrl } from '../utils/videoUrl';
import { SellerVideoUrlField } from './SellerVideoUrlField';

interface SellVehicleModalProps {
  dealers: Dealer[];
  vehicleTypes: string[];
  session: AuthSession | null;
  onClose: () => void;
  onAddListing: (listing: VehicleListing, updatedTypes?: string[]) => void;
}

const AVAILABLE_COUNTRIES = [
  'United States',
  'Philippines',
  'Japan',
  'Germany',
  'United Kingdom',
  'United Arab Emirates',
  'Australia',
  'Canada',
  'Singapore',
];

export const SellVehicleModal: React.FC<SellVehicleModalProps> = ({
  dealers,
  vehicleTypes,
  session,
  onClose,
  onAddListing,
}) => {
  const member = session?.role === 'member' ? session.member : null;

  const [stockNumber, setStockNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [trim, setTrim] = useState('');
  const [year, setYear] = useState(2024);
  const [price, setPrice] = useState(45000);
  const [discountPrice, setDiscountPrice] = useState<number | ''>('');
  const [country, setCountry] = useState(member?.country || 'United States');
  const [city, setCity] = useState(member?.city || '');
  const [mileage, setMileage] = useState(12500);
  const [mileageUnit, setMileageUnit] = useState<'km' | 'mi'>('km');
  const [bodyType, setBodyType] = useState<BodyType>(vehicleTypes[0] || 'SUV');
  const [transmission, setTransmission] =
    useState<VehicleListing['transmission']>('Automatic');
  const [fuelType, setFuelType] = useState<VehicleListing['fuelType']>('Petrol');
  const [drivetrain, setDrivetrain] = useState('AWD');
  const [exteriorColor, setExteriorColor] = useState('Pearl White');
  const [runningCondition, setRunningCondition] = useState('Runs & Drives · Inspected');
  const [condition, setCondition] = useState<VehicleCondition>('Used');
  const [sellerType, setSellerType] = useState<SellerType>(
    member?.accountType || 'Dealership'
  );
  const [selectedDealerId, setSelectedDealerId] = useState(dealers[0]?.id || '');
  const [sellerName, setSellerName] = useState(
    member?.companyName || member?.fullName || ''
  );
  const [sellerContact, setSellerContact] = useState(member?.email || '');
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('');

  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageOptimizing, setImageOptimizing] = useState(false);
  const [imageOptimizeNote, setImageOptimizeNote] = useState('');
  const [video360Url, setVideo360Url] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remainingSlots = MAX_IMAGES_PER_LISTING - images.length;
    e.target.value = '';
    if (remainingSlots <= 0) {
      setImageOptimizeNote(`Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached. Remove a photo first to upload another.`);
      return;
    }

    const allSelected = Array.from(files);
    const selectedFiles = allSelected.slice(0, remainingSlots);
    const skippedCount = allSelected.length - selectedFiles.length;
    setImageOptimizing(true);
    setImageOptimizeNote('');

    try {
      let totalOrig = 0;
      let totalFinal = 0;
      const newUrls: string[] = [];
      for (const file of selectedFiles) {
        const optimized = await optimizeUploadedImage(file, {
          maxWidth: 1440,
          maxHeight: 1080,
          targetMaxBytes: 420 * 1024,
        });
        totalOrig += optimized.originalBytes;
        totalFinal += optimized.finalBytes;
        newUrls.push(optimized.dataUrl);
      }
      setImages((prev) => [...prev, ...newUrls].slice(0, MAX_IMAGES_PER_LISTING));
      const limitSuffix =
        skippedCount > 0
          ? ` (${skippedCount} extra file(s) skipped due to ${MAX_IMAGES_PER_LISTING}-image limit)`
          : '';
      setImageOptimizeNote(
        `Auto-resized ${newUrls.length} photo(s) under 450 KB each: ${formatFileSize(totalOrig)} → ${formatFileSize(totalFinal)} for faster load times.${limitSuffix}`
      );
    } catch {
      setImageOptimizeNote('Could not optimize one or more uploaded images.');
    } finally {
      setImageOptimizing(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (images.length >= MAX_IMAGES_PER_LISTING) {
      setImageOptimizeNote(`Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached.`);
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setImageUrlInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!make.trim() || !model.trim() || !city.trim() || !description.trim()) {
      setErrorMsg('Please complete the vehicle make, model, city, and main description.');
      return;
    }

    if (images.length === 0) {
      setErrorMsg('Please provide at least one vehicle photo for the auto-carousel.');
      return;
    }

    if (images.length > MAX_IMAGES_PER_LISTING) {
      setErrorMsg(`Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.`);
      return;
    }

    const parsedVideo = parseSellerVideoUrl(video360Url);
    if (!parsedVideo.isValid) {
      setErrorMsg(
        parsedVideo.errorReason ||
          'Please provide a valid YouTube or video URL (or generate a 360° Photo Reel).'
      );
      return;
    }

    const chosenDealer =
      !member && sellerType === 'Dealership'
        ? dealers.find((d) => d.id === selectedDealerId)
        : undefined;

    const finalSellerName = member
      ? member.companyName || member.fullName
      : sellerType === 'Dealership' && chosenDealer
        ? chosenDealer.name
        : sellerName.trim() || 'Verified Private Seller';

    const validDiscount =
      typeof discountPrice === 'number' && discountPrice > 0 && discountPrice < price
        ? Math.round(discountPrice)
        : undefined;

    const payload: Partial<VehicleListing> = {
      stockNumber: stockNumber.trim() || undefined,
      title: `${year} ${make.trim()} ${model.trim()}${trim.trim() ? ` ${trim.trim()}` : ''}`,
      make: make.trim(),
      model: model.trim(),
      trim: trim.trim() || undefined,
      year,
      price,
      discountPrice: validDiscount,
      currency: 'USD',
      country,
      city: city.trim(),
      mileage,
      mileageUnit,
      bodyType,
      transmission,
      fuelType,
      drivetrain: drivetrain.trim() || 'FWD',
      exteriorColor: exteriorColor.trim() || 'Unspecified',
      runningCondition: runningCondition.trim() || 'Runs & Drives',
      condition,
      sellerType,
      dealerId: chosenDealer?.id,
      sellerName: finalSellerName,
      sellerContact: sellerContact.trim() || chosenDealer?.phone || 'Direct message via platform',
      sellerLogo: member?.logoUrl,
      description: description.trim(),
      highlights: highlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      images,
      video360Url: parsedVideo.safeUrl || video360Url.trim(),
      video360Label:
        parsedVideo.kind === 'turntable'
          ? 'Seller-Provided 360° Orbit Reel'
          : `Seller Walkaround Video (${parsedVideo.providerName})`,
    };

    if (session?.token) {
      setSubmitting(true);
      try {
        const res = await fetch('/api/listings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Could not publish listing.');
          return;
        }
        onAddListing(
          data.listing as VehicleListing,
          Array.isArray(data.vehicleTypes) ? (data.vehicleTypes as string[]) : undefined
        );
        onClose();
      } catch {
        setErrorMsg('Network error publishing listing.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="List a Vehicle"
        className="relative my-4 w-full max-w-[820px] overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-4 border-b px-6 py-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
              Sell a Vehicle Worldwide
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Provide vehicle photos (for the auto-carousel), main description, and your 360° walkaround video.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing form"
            className="flex h-9 w-9 items-center justify-center border cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {errorMsg && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: '#dc2626',
                color: '#dc2626',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Location & Seller Info */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Country
              </label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {AVAILABLE_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                City / Region
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Makati, Austin, Tokyo"
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Stock Number (Optional)
              </label>
              <input
                type="text"
                value={stockNumber}
                onChange={(e) => setStockNumber(e.target.value)}
                placeholder="e.g., SCOT-204"
                className="w-full border px-3 py-2 text-sm font-mono"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
          </div>

          {!member && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Seller Account Type
                </label>
                <select
                  value={sellerType}
                  onChange={(e) => setSellerType(e.target.value as SellerType)}
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <option value="Private Seller">Private Seller</option>
                  <option value="Dealership">Dealership</option>
                </select>
              </div>
              {sellerType === 'Dealership' ? (
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Partner Dealership
                  </label>
                  <select
                    value={selectedDealerId}
                    onChange={(e) => setSelectedDealerId(e.target.value)}
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {dealers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.country})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Seller Name
                  </label>
                  <input
                    type="text"
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Direct Contact
                </label>
                <input
                  type="text"
                  value={sellerContact}
                  onChange={(e) => setSellerContact(e.target.value)}
                  placeholder="Phone, Viber, or Email"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Core Vehicle Specs */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Year
              </label>
              <input
                type="number"
                min={1950}
                max={2027}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full border px-3 py-2 text-sm tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Make
              </label>
              <input
                type="text"
                required
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="Toyota, Porsche..."
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Model
              </label>
              <input
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Land Cruiser, 911..."
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Trim
              </label>
              <input
                type="text"
                value={trim}
                onChange={(e) => setTrim(e.target.value)}
                placeholder="Carrera GTS, ZX..."
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Price (USD $)
              </label>
              <div className="relative">
                <span
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  $
                </span>
                <input
                  type="number"
                  min={100}
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="w-full border py-2 pl-7 pr-3 text-sm tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Discount Price (USD $)
              </label>
              <div className="relative">
                <span
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  $
                </span>
                <input
                  type="number"
                  min={0}
                  value={discountPrice}
                  onChange={(e) =>
                    setDiscountPrice(e.target.value ? Number(e.target.value) : '')
                  }
                  placeholder="Optional promo price"
                  className="w-full border py-2 pl-7 pr-3 text-sm tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Mileage
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={mileage}
                  onChange={(e) => setMileage(Number(e.target.value))}
                  className="w-full border px-2.5 py-2 text-sm tabular-nums"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
                <select
                  value={mileageUnit}
                  onChange={(e) => setMileageUnit(e.target.value as 'km' | 'mi')}
                  className="border px-2 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <option value="km">km</option>
                  <option value="mi">mi</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Type
              </label>
              <select
                value={bodyType}
                onChange={(e) => setBodyType(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {vehicleTypes.map((typeOption) => (
                  <option key={typeOption} value={typeOption}>
                    {typeOption}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as VehicleCondition)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <option value="Used">Used</option>
                <option value="Certified Pre-Owned">Certified Pre-Owned</option>
                <option value="New">New</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Running Condition
              </label>
              <input
                type="text"
                value={runningCondition}
                onChange={(e) => setRunningCondition(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Transmission
              </label>
              <select
                value={transmission}
                onChange={(e) =>
                  setTransmission(e.target.value as VehicleListing['transmission'])
                }
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <option value="Automatic">Automatic</option>
                <option value="Manual">Manual</option>
                <option value="PDK / Dual-Clutch">PDK / Dual-Clutch</option>
                <option value="Single-Speed EV">Single-Speed EV</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Fuel Type
              </label>
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as VehicleListing['fuelType'])}
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Electric">Electric</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Exterior Color
              </label>
              <input
                type="text"
                value={exteriorColor}
                onChange={(e) => setExteriorColor(e.target.value)}
                placeholder="Pearl White"
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
          </div>

          <input type="hidden" value={drivetrain} onChange={(e) => setDrivetrain(e.target.value)} />

          {/* Main Description & Highlights */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Main Description (Required)
              </label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe service history, condition, title/OR-CR status, and key upgrades..."
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Key Highlights (One per line)
              </label>
              <textarea
                rows={4}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder="Clean title / OR-CR&#10;Single owner&#10;Complete maintenance records"
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>
          </div>

          {/* Seller-Provided Car Photos (Auto-Carousel) */}
          <div
            className="border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-sm" style={{ color: 'var(--text-primary)' }}>
                  Vehicle Photos ({images.length}/{MAX_IMAGES_PER_LISTING} max · Auto-Carousel)
                </h4>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Upload up to {MAX_IMAGES_PER_LISTING} images per listing. Photos are auto-resized below 450 KB (under 2 MB) to save space and speed up loading.
                </p>
              </div>
              <label
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${
                  images.length >= MAX_IMAGES_PER_LISTING || imageOptimizing
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {imageOptimizing
                    ? 'Resizing...'
                    : images.length >= MAX_IMAGES_PER_LISTING
                      ? `Limit Reached (${MAX_IMAGES_PER_LISTING}/${MAX_IMAGES_PER_LISTING})`
                      : 'Upload Photos'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={imageOptimizing || images.length >= MAX_IMAGES_PER_LISTING}
                  onChange={(e) => void handleImageFileUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            {imageOptimizeNote && (
              <p className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                {imageOptimizeNote}
              </p>
            )}

            <div className="flex gap-2">
              <input
                type="url"
                value={imageUrlInput}
                disabled={images.length >= MAX_IMAGES_PER_LISTING}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder={
                  images.length >= MAX_IMAGES_PER_LISTING
                    ? `Maximum ${MAX_IMAGES_PER_LISTING} photos reached`
                    : 'Or paste an image URL and click Add'
                }
                className="flex-1 border px-3 py-1.5 text-xs disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
              <button
                type="button"
                disabled={images.length >= MAX_IMAGES_PER_LISTING}
                onClick={handleAddImageUrl}
                className="inline-flex items-center gap-1 border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>

            {images.length > 0 && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {images.map((img, idx) => (
                  <div
                    key={`upload-${idx}`}
                    className="relative h-16 w-24 overflow-hidden border"
                    style={{
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <img
                      src={img}
                      alt={`Uploaded preview ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/70 text-white cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Seller-Provided Walkaround Video URL */}
          <SellerVideoUrlField
            value={video360Url}
            onChange={setVideo360Url}
            fallbackImages={images}
            vehicleTitle={`${year} ${make} ${model}`.trim() || 'Your Vehicle'}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="border px-4 py-2 text-sm font-medium cursor-pointer"
              style={{
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {submitting ? 'Publishing...' : 'Publish Vehicle Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
