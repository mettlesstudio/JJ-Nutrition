import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import { publicApi, ApiRequestError, type AvailabilitySlotDTO } from '../lib/apiClient';

interface ManageBookingPageProps {
  token: string;
  onNavigateHome: () => void;
}

export const ManageBookingPage: React.FC<ManageBookingPageProps> = ({ token, onNavigateHome }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<any>(null);
  const [slots, setSlots] = useState<AvailabilitySlotDTO[]>([]);
  const [selectedNewSlot, setSelectedNewSlot] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadBooking = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await publicApi.getBookingManagement(token);
      setBooking(data);
      if (data.can_reschedule && data.consultation_type_id) {
        const today = new Date();
        const from = today.toISOString().slice(0, 10);
        const toDate = new Date(today.getTime() + 21 * 86400000).toISOString().slice(0, 10);
        const avail = await publicApi.getAvailability(data.consultation_type_id, from, toDate);
        setSlots(avail.slots);
      }
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to load booking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooking();
  }, [token]);

  const handleReschedule = async () => {
    if (!selectedNewSlot) return;
    setError(null);
    try {
      await publicApi.requestReschedule(token, selectedNewSlot);
      setActionMessage('Your appointment has been rescheduled.');
      await loadBooking();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Reschedule failed.');
    }
  };

  const handleCancelRequest = async () => {
    if (!cancelReason.trim()) return;
    setError(null);
    try {
      await publicApi.requestCancellation(token, cancelReason, isEmergency);
      setActionMessage('Your cancellation request has been submitted for Practitioner Selvi to review.');
      await loadBooking();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Cancellation request failed.');
    }
  };

  return (
    <main className="min-h-screen pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto font-montserrat">
      <button
        type="button"
        onClick={onNavigateHome}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/85 border border-[#CDE0F3] text-[#044AA3] text-sm font-semibold mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="rounded-3xl bg-white/95 border border-[#CDE0F3] shadow-[0_16px_50px_rgba(4,74,163,0.08)] p-6 sm:p-10 space-y-6">
        <h1 className="font-heading font-medium text-3xl sm:text-4xl text-[#10243D]">
          Manage Your Consultation
        </h1>

        {loading && (
          <div className="py-10 flex items-center justify-center gap-2 text-[#555555]">
            <Loader2 className="w-5 h-5 animate-spin text-[#044AA3]" />
            <span>Loading booking details...</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {actionMessage && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>{actionMessage}</span>
          </div>
        )}

        {!loading && booking && (
          <>
            <div className="rounded-2xl bg-[#F4F8FC] border border-[#CDE0F3] p-5 space-y-2 text-sm text-[#10243D]">
              <div><strong>Reference:</strong> {booking.booking_reference}</div>
              <div><strong>Consultation:</strong> {booking.consultation_name} ({booking.duration_minutes} mins)</div>
              <div><strong>Fee Paid:</strong> AUD ${(booking.price_snapshot_cents / 100).toFixed(2)}</div>
              <div><strong>Status:</strong> {booking.booking_status} • Payment: {booking.payment_status}</div>
              <div><strong>Timezone:</strong> {booking.local_timezone}</div>
              {booking.google_meet_url && (
                <div>
                  <strong>Google Meet:</strong>{' '}
                  <a href={booking.google_meet_url} target="_blank" rel="noreferrer" className="text-[#044AA3] underline">
                    {booking.google_meet_url}
                  </a>
                </div>
              )}
              <div className="text-xs text-[#555555] pt-1">{booking.cancellation_policy_summary}</div>
            </div>

            {booking.can_reschedule && (
              <div className="rounded-2xl border border-[#CDE0F3] p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-[#10243D]">
                  <Calendar className="w-4 h-4 text-[#044AA3]" />
                  <span>Reschedule Appointment</span>
                </div>
                <select
                  value={selectedNewSlot}
                  onChange={(e) => setSelectedNewSlot(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-[#CDE0F3] text-sm"
                >
                  <option value="">Select a new available time...</option>
                  {slots.map((s) => (
                    <option key={s.start_utc} value={s.start_utc}>
                      {s.local_date} at {s.local_start_time} ({s.timezone})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedNewSlot}
                  onClick={handleReschedule}
                  className="px-6 py-2.5 rounded-full bg-[#044AA3] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Confirm Reschedule
                </button>
              </div>
            )}

            {booking.can_request_cancellation && (
              <div className="rounded-2xl border border-[#CDE0F3] p-5 space-y-3">
                <h3 className="font-semibold text-[#10243D]">Request Cancellation &amp; Refund Review</h3>
                <textarea
                  rows={2}
                  placeholder="Reason for cancellation..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#CDE0F3] text-sm"
                />
                <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isEmergency}
                    onChange={(e) => setIsEmergency(e.target.checked)}
                  />
                  <span>This is a genuine medical or family emergency for individual review</span>
                </label>
                <button
                  type="button"
                  disabled={!cancelReason.trim()}
                  onClick={handleCancelRequest}
                  className="px-6 py-2.5 rounded-full bg-slate-900 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Submit Cancellation Request
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
};
