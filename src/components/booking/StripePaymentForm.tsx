import React, { useState } from 'react';
import { PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { Lock, Loader2, AlertCircle } from 'lucide-react';

interface StripePaymentFormProps {
  amountAUD: number;
  onPaymentSubmitted: () => void;
  onError: (msg: string) => void;
}

export const StripePaymentForm: React.FC<StripePaymentFormProps> = ({
  amountAUD,
  onPaymentSubmitted,
  onError,
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitting) return;

    setSubmitting(true);
    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
      });

      if (result.error) {
        onError(result.error.message || 'Payment could not be completed.');
        setSubmitting(false);
        return;
      }

      // Do NOT treat client resolution alone as confirmation; trigger server polling
      onPaymentSubmitted();
    } catch {
      onError('Unexpected error submitting payment.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-white border border-[#CDE0F3] rounded-3xl p-5 sm:p-6 shadow-[0_2px_12px_rgba(16,36,61,0.04)]">
        <PaymentElement />
        <div className="flex items-center gap-2 pt-3.5 mt-4 border-t border-[#CDE0F3]/60 text-[11px] font-montserrat text-[#555555]">
          <Lock className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
          <span>Encrypted payment via Stripe Australia (AUD).</span>
        </div>
      </div>

      <button
        type="submit"
        disabled={!stripe || !elements || submitting}
        className="w-full min-h-[48px] py-3.5 px-6 rounded-full bg-accent text-white hover:bg-accent-strong text-sm font-montserrat font-semibold flex items-center justify-center gap-2 shadow-[0_4px_14px_rgba(4,74,163,0.28)] hover:shadow-[0_6px_20px_rgba(3,59,133,0.36)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            <span>Processing Payment...</span>
          </>
        ) : (
          <>
            <span>Pay AUD ${amountAUD}.00</span>
            <Lock className="w-4 h-4 flex-shrink-0" />
          </>
        )}
      </button>
    </form>
  );
};

export const PaymentSetupNotice: React.FC<{ reason?: string | null }> = ({ reason }) => (
  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 flex items-start gap-3 text-amber-950 font-montserrat">
    <AlertCircle className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
    <div className="text-xs sm:text-sm leading-relaxed space-y-1">
      <div className="font-semibold">Payment Provider Setup Mode</div>
      <p>
        {reason ||
          'Stripe publishable/secret keys are not yet configured. Online payments and production bookings are safely disabled until configured.'}
      </p>
    </div>
  </div>
);
