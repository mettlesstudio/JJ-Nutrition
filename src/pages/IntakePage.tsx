import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Loader2, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { publicApi, ApiRequestError } from '../lib/apiClient';

interface IntakePageProps {
  token: string;
  onNavigateHome: () => void;
}

export const IntakePage: React.FC<IntakePageProps> = ({ token, onNavigateHome }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<any>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    medical_conditions: '',
    prescription_medications: '',
    non_prescription_medications: '',
    allergies_sensitivities: '',
    supplements_herbs: '',
    pathology_investigations: '',
    pregnancy_breastfeeding_procedures: '',
    additional_notes: '',
    document_paths: [] as string[],
  });

  useEffect(() => {
    let active = true;
    publicApi
      .getIntakeForm(token)
      .then((res) => {
        if (!active) return;
        setMeta(res);
        setSubmitted(Boolean(res.already_submitted));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiRequestError ? err.message : 'Unable to load questionnaire.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await publicApi.uploadIntakeDocument(token, file);
      setForm((prev) => ({
        ...prev,
        document_paths: [...prev.document_paths, res.object_path],
      }));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await publicApi.submitIntakeForm(token, form);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto">
      <button
        type="button"
        onClick={onNavigateHome}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/85 border border-[#CDE0F3] text-[#044AA3] font-montserrat text-sm font-semibold mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="rounded-3xl bg-white/95 border border-[#CDE0F3] shadow-[0_16px_50px_rgba(4,74,163,0.08)] p-6 sm:p-10">
        <div className="flex items-center gap-2 text-[#044AA3] font-montserrat text-xs font-semibold uppercase tracking-wider mb-2">
          <ShieldCheck className="w-4 h-4" />
          <span>Confidential Clinical Health Questionnaire</span>
        </div>

        <h1 className="font-heading font-medium text-3xl sm:text-4xl text-[#10243D] mb-2">
          Post-Booking Health Intake
        </h1>

        {loading && (
          <div className="py-12 flex items-center justify-center gap-2 text-[#555555] font-montserrat">
            <Loader2 className="w-5 h-5 animate-spin text-[#044AA3]" />
            <span>Verifying secure questionnaire link...</span>
          </div>
        )}

        {!loading && error && !meta && (
          <div className="mt-4 rounded-2xl bg-red-50 border border-red-200 p-5 flex items-start gap-3 text-red-800 font-montserrat text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {!loading && meta && submitted && (
          <div className="mt-6 rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="font-heading text-2xl text-[#10243D]">
              Questionnaire Submitted Securely
            </h2>
            <p className="font-montserrat text-sm text-[#334155]">
              Thank you. Your confidential health intake for booking{' '}
              <strong>{meta.booking_reference}</strong> has been received for Practitioner Selvi to
              review before your consultation.
            </p>
          </div>
        )}

        {!loading && meta && !submitted && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5 font-montserrat">
            <div className="rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3] p-4 text-sm text-[#10243D]">
              <strong>Booking Reference:</strong> {meta.booking_reference} •{' '}
              <strong>{meta.consultation_name}</strong>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            {[
              ['medical_conditions', 'Existing Medical Conditions & Diagnoses'],
              ['prescription_medications', 'Current Prescription Medications'],
              ['non_prescription_medications', 'Non-Prescription / Over-the-Counter Medications'],
              ['allergies_sensitivities', 'Known Allergies & Sensitivities'],
              ['supplements_herbs', 'Current Supplements & Herbal Products'],
              ['pathology_investigations', 'Relevant Pathology Results & Medical Investigations'],
              [
                'pregnancy_breastfeeding_procedures',
                'Pregnancy, Breastfeeding, or Planned Surgical Procedures (if applicable)',
              ],
              ['additional_notes', 'Additional Health Notes or Questions for Selvi'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-sm font-semibold text-[#10243D] mb-1.5">{label}</label>
                <textarea
                  rows={2}
                  value={(form as any)[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full p-3 rounded-xl border border-[#CDE0F3] text-sm text-[#10243D] focus:outline-none focus:border-[#044AA3]"
                />
              </div>
            ))}

            <div>
              <label className="block text-sm font-semibold text-[#10243D] mb-1.5">
                Optional Supporting Documents (Pathology / Labs — Private Storage)
              </label>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[#CDE0F3] bg-[#F4F8FC] hover:bg-[#EBF2FA] text-xs font-semibold text-[#044AA3] cursor-pointer">
                <FileUp className="w-4 h-4" />
                <span>{uploading ? 'Uploading securely...' : 'Upload Document (PDF / Image)'}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              {form.document_paths.length > 0 && (
                <p className="text-xs text-emerald-700 mt-1.5">
                  {form.document_paths.length} file(s) uploaded to private storage.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-full bg-[#044AA3] hover:bg-[#0789D2] text-white font-semibold text-sm sm:text-base transition-all cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting Securely...' : 'Submit Confidential Health Questionnaire'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
};
