import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  Mic,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiRequest, apiUpload } from "../api/client";
import type { Donation, FoodCategory } from "../types";

const ALLERGEN_OPTIONS = ["gluten", "dairy", "nuts", "soy", "eggs", "shellfish"];

interface Props {
  categories: FoodCategory[];
  onCreated: () => Promise<void>;
  onCancel: () => void;
}

export const DonationWizard: React.FC<Props> = ({ categories, onCreated, onCancel }) => {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // AI assistance state
  const [voiceInput, setVoiceInput] = useState("");
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiAssisted, setAiAssisted] = useState(false);
  const [aiReviewed, setAiReviewed] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);

  // Step 1
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id || 1);
  const [description, setDescription] = useState("");
  const [isVegetarian, setIsVegetarian] = useState(true);

  // Step 2
  const [quantityMeals, setQuantityMeals] = useState(25);
  const [estimatedWeightKg, setEstimatedWeightKg] = useState("8.5");
  const [storageCondition, setStorageCondition] = useState("hot_insulated");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [packagingNotes, setPackagingNotes] = useState("");

  // Step 3
  const now = new Date();
  const toLocalInput = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const [preparedAt, setPreparedAt] = useState(
    toLocalInput(new Date(now.getTime() - 45 * 60 * 1000))
  );
  const [pickupDeadline, setPickupDeadline] = useState(
    toLocalInput(new Date(now.getTime() + 4 * 60 * 60 * 1000))
  );
  const [locality, setLocality] = useState("Saheed Nagar");
  const [pickupAddress, setPickupAddress] = useState("");
  const [safetyDeclared, setSafetyDeclared] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const applyCategoryBySlug = (slug: string) => {
    const match = categories.find((c) => c.slug === slug);
    if (match) setCategoryId(match.id);
  };

  const runVoiceLoop = async () => {
    if (voiceInput.trim().length < 5) {
      setError("Enter or speak at least a short description for VoiceLoop.");
      return;
    }
    setError(null);
    setAiBusy(true);
    try {
      const res = await apiRequest<{
        mode: string;
        extracted: {
          title: string;
          quantity_meals: number | null;
          category_slug: string;
          is_vegetarian: boolean;
          storage_condition: string;
          suggested_deadline_iso: string | null;
        };
        review_notice: string;
      }>("/ai/voiceloop", {
        method: "POST",
        body: JSON.stringify({ transcript: voiceInput }),
      });
      const ext = res.extracted;
      if (ext.title) setTitle(ext.title);
      if (ext.quantity_meals) setQuantityMeals(ext.quantity_meals);
      if (ext.category_slug) applyCategoryBySlug(ext.category_slug);
      setIsVegetarian(ext.is_vegetarian);
      if (ext.storage_condition) setStorageCondition(ext.storage_condition);
      if (ext.suggested_deadline_iso) {
        setPickupDeadline(toLocalInput(new Date(ext.suggested_deadline_iso)));
      }
      setAiAssisted(true);
      setAiReviewed(false);
      setAiNotice(`VoiceLoop (${res.mode}) populated draft fields. ${res.review_notice}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const startBrowserSpeech = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setError("Browser speech recognition is unavailable here; type your message instead.");
      return;
    }
    const recognition = new SR();
    recognition.lang = "en-IN";
    recognition.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript || "";
      setVoiceInput(text);
    };
    recognition.start();
  };

  const runFoodVision = async () => {
    if (!photo) {
      setError("Select a food photograph first.");
      return;
    }
    setError(null);
    setAiBusy(true);
    try {
      const res = await apiUpload<{
        mode: string;
        suggested_title: string;
        likely_category_slug: string;
        packaging_notes: string;
        safety_disclaimer: string;
      }>("/ai/foodvision", photo);
      if (res.suggested_title) setTitle(res.suggested_title);
      if (res.likely_category_slug) applyCategoryBySlug(res.likely_category_slug);
      if (res.packaging_notes) setPackagingNotes(res.packaging_notes);
      setAiAssisted(true);
      setAiReviewed(false);
      setAiNotice(`FoodVision (${res.mode}): ${res.safety_disclaimer}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const handleSubmit = async (publish: boolean) => {
    setError(null);
    if (publish && !safetyDeclared) {
      setError("Please accept the FSSAI food safety responsibility declaration to publish.");
      return;
    }
    if (publish && aiAssisted && !aiReviewed) {
      setError("Please confirm that you reviewed all AI-suggested fields before publishing.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiRequest<{ donation: Donation }>("/donations", {
        method: "POST",
        body: JSON.stringify({
          title,
          category_id: categoryId,
          description,
          is_vegetarian: isVegetarian,
          quantity_meals: Number(quantityMeals),
          estimated_weight_kg: estimatedWeightKg ? Number(estimatedWeightKg) : null,
          storage_condition: storageCondition,
          allergens,
          packaging_notes: packagingNotes,
          prepared_at: new Date(preparedAt).toISOString(),
          pickup_deadline: new Date(pickupDeadline).toISOString(),
          locality,
          pickup_address: pickupAddress || `${locality}, Bhubaneswar`,
          donor_safety_declaration: safetyDeclared,
          ai_assisted_entry: aiAssisted,
          ai_fields_reviewed_by_human: aiReviewed,
          publish,
        }),
      });

      if (photo) {
        await apiUpload(`/donations/${created.donation.id}/images`, photo);
      }
      await onCreated();
    } catch (err: any) {
      setError(err.message || "Could not create donation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-cream-200 rounded-2xl p-6 mb-6 shadow-sm">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-lg font-semibold text-forest-900">Create Food Donation</h3>
          <p className="text-xs text-stone-500">Step {step} of 3</p>
        </div>
        <div className="flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 w-10 rounded-full transition ${
                s <= step ? "bg-emerald-600" : "bg-cream-200"
              }`}
            />
          ))}
        </div>
      </div>

      {/* VoiceLoop Assist Bar */}
      <div className="mb-4 rounded-xl bg-forest-50 border border-forest-100 p-3.5">
        <p className="text-xs font-semibold text-forest-900 flex items-center gap-1.5 mb-2">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          VoiceLoop Quick-Fill (Optional AI Draft)
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={voiceInput}
            onChange={(e) => setVoiceInput(e.target.value)}
            placeholder='e.g., "I have 25 packets of vegetarian rice meals available before 7 PM."'
            className="flex-1 min-w-[200px] text-xs rounded-lg border border-stone-300 bg-white px-3 py-2"
          />
          <button
            type="button"
            onClick={startBrowserSpeech}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-2 rounded-lg border border-cream-200 bg-white hover:bg-cream-100 text-forest-800"
          >
            <Mic className="w-3.5 h-3.5" /> Speak
          </button>
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void runVoiceLoop()}
            className="text-xs px-3 py-2 rounded-lg bg-forest-800 hover:bg-forest-700 text-white font-medium disabled:opacity-60"
          >
            {aiBusy ? "Parsing..." : "Populate form"}
          </button>
        </div>
      </div>

      {aiNotice && (
        <div className="mb-4 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2.5">
          {aiNotice}
        </div>
      )}

      {error && (
        <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Listing title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., 25 Vegetarian Rice & Dal Meal Boxes"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Food category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Dietary type</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsVegetarian(true)}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium border ${
                    isVegetarian
                      ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                      : "border-stone-300 text-stone-600"
                  }`}
                >
                  Vegetarian
                </button>
                <button
                  type="button"
                  onClick={() => setIsVegetarian(false)}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium border ${
                    !isVegetarian
                      ? "bg-amber-50 border-amber-500 text-amber-800"
                      : "border-stone-300 text-stone-600"
                  }`}
                >
                  Non-Vegetarian
                </button>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe contents and condition."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Quantity (meals)
              </label>
              <input
                type="number"
                min={1}
                value={quantityMeals}
                onChange={(e) => setQuantityMeals(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Est. weight (kg)
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                value={estimatedWeightKg}
                onChange={(e) => setEstimatedWeightKg(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Storage condition
              </label>
              <select
                value={storageCondition}
                onChange={(e) => setStorageCondition(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="hot_insulated">Hot insulated</option>
                <option value="ambient">Ambient</option>
                <option value="chilled">Chilled</option>
                <option value="frozen">Frozen</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-2">
              Allergens present (select all that apply)
            </label>
            <div className="flex flex-wrap gap-2">
              {ALLERGEN_OPTIONS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`px-3 py-1 rounded-full text-xs font-medium capitalize border transition ${
                    allergens.includes(a)
                      ? "bg-forest-800 text-white border-forest-800"
                      : "bg-cream-50 text-stone-700 border-cream-200 hover:bg-forest-50"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Packaging notes
            </label>
            <input
              value={packagingNotes}
              onChange={(e) => setPackagingNotes(e.target.value)}
              placeholder="e.g., Sealed food-grade biodegradable containers"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Prepared timestamp
              </label>
              <input
                type="datetime-local"
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Safe pickup deadline
              </label>
              <input
                type="datetime-local"
                value={pickupDeadline}
                onChange={(e) => setPickupDeadline(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Locality (shown publicly)
              </label>
              <input
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Exact pickup address (private until accepted)
              </label>
              <input
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="Street, building, loading bay"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border border-dashed border-stone-300 rounded-xl p-4 bg-cream-50 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <ImagePlus className="w-5 h-5 text-forest-800 shrink-0" />
              <div className="text-xs">
                <p className="font-medium text-forest-900">
                  {photo ? photo.name : "Attach optional food photograph (PNG, JPG, WebP)"}
                </p>
                <p className="text-stone-500">
                  Max 5 MB. FoodVision never certifies food safety from images.
                </p>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
              />
            </label>
            {photo && (
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void runFoodVision()}
                className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-forest-800 text-white hover:bg-forest-700"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Analyze with FoodVision
              </button>
            )}
          </div>

          {aiAssisted && (
            <label className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200">
              <input
                type="checkbox"
                checked={aiReviewed}
                onChange={(e) => setAiReviewed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I have personally reviewed and confirmed all fields suggested by VoiceLoop or
                FoodVision.
              </span>
            </label>
          )}

          <label className="flex items-start gap-2.5 text-xs text-stone-700 bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200">
            <input
              type="checkbox"
              checked={safetyDeclared}
              onChange={(e) => setSafetyDeclared(e.target.checked)}
              className="mt-0.5"
            />
            <span className="flex items-start gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                I confirm this food was prepared, stored, and packaged hygienically in accordance
                with applicable FSSAI surplus food recovery regulations and accept donor handling
                responsibility.
              </span>
            </span>
          </label>
        </div>
      )}

      <div className="mt-6 pt-4 border-t border-cream-200 flex items-center justify-between">
        <div className="flex gap-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1 text-sm px-3 py-2 rounded-lg border border-cream-200 text-stone-700 hover:bg-cream-50"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="text-sm px-3 py-2 rounded-lg text-stone-600 hover:bg-cream-100"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="flex gap-2">
          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && title.trim().length < 3) {
                  setError("Please enter a listing title (at least 3 characters).");
                  return;
                }
                setError(null);
                setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1 text-sm px-4 py-2 rounded-lg bg-forest-800 hover:bg-forest-700 text-white font-medium"
            >
              Next <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                className="text-sm px-4 py-2 rounded-lg border border-cream-200 text-stone-700 hover:bg-cream-50 font-medium"
              >
                Save draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(true)}
                className="inline-flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? "Publishing..." : "Publish donation"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
