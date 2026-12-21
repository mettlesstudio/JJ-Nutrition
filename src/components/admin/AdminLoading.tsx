import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, WifiOff } from 'lucide-react';

export interface CircularSpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

const SPINNER_SIZES = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-6 h-6',
};

export const CircularSpinner: React.FC<CircularSpinnerProps> = ({
  size = 'sm',
  className = '',
  label = 'Loading',
}) => (
  <Loader2
    aria-label={label}
    role="status"
    className={`${SPINNER_SIZES[size]} animate-spin flex-shrink-0 ${className}`}
  />
);

export interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

const BTN_VARIANTS = {
  primary: 'bg-teal-700 hover:bg-teal-800 text-white border border-transparent',
  secondary: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white border border-transparent',
  ghost: 'bg-transparent hover:bg-slate-100 text-slate-600 border border-transparent',
};

const BTN_SIZES = {
  sm: 'px-3 py-1.5 text-xs min-h-[32px]',
  md: 'px-3.5 py-2 text-xs min-h-[36px]',
};

export const LoadingButton: React.FC<LoadingButtonProps> = ({
  loading = false,
  loadingText,
  icon,
  variant = 'primary',
  size = 'md',
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${BTN_VARIANTS[variant]} ${BTN_SIZES[size]} ${className}`}
    {...rest}
  >
    {loading ? (
      <>
        <CircularSpinner size="sm" />
        <span>{loadingText || children}</span>
      </>
    ) : (
      <>
        {icon}
        <span>{children}</span>
      </>
    )}
  </button>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`admin-skeleton rounded-md bg-slate-200/75 ${className}`} />
);

export const CardSkeleton: React.FC<{ lines?: number; className?: string }> = ({
  lines = 3,
  className = '',
}) => (
  <div className={`bg-white border border-slate-200 rounded-xl p-4 space-y-3 ${className}`} aria-hidden="true">
    <div className="flex items-center justify-between gap-2">
      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="h-4 w-16 rounded-full" />
    </div>
    {Array.from({ length: lines }).map((_, idx) => (
      <Skeleton key={idx} className={`h-3 ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`} />
    ))}
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number; cols?: number; className?: string }> = ({
  rows = 5,
  cols = 4,
  className = '',
}) => (
  <div className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${className}`} aria-hidden="true">
    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-8 w-24 rounded-lg" />
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="px-4 py-3.5 flex items-center gap-4">
          {Array.from({ length: cols }).map((_, cIdx) => (
            <Skeleton
              key={cIdx}
              className={`h-3.5 ${cIdx === 0 ? 'w-1/3' : cIdx === cols - 1 ? 'w-16 ml-auto' : 'w-1/5'}`}
            />
          ))}
        </div>
      ))}
    </div>
  </div>
);

export const PageSkeleton: React.FC<{ tab?: string }> = ({ tab }) => (
  <div className="space-y-4" role="status" aria-live="polite" aria-label="Loading admin data">
    {tab === 'appointments' ? (
      <div className="flex flex-col lg:flex-row gap-4">
        <div className="w-full lg:w-[360px] xl:w-[380px] flex-shrink-0">
          <TableSkeleton rows={6} cols={2} />
        </div>
        <div className="flex-1 min-w-0 space-y-4">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={3} />
        </div>
      </div>
    ) : tab === 'pricing' ? (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5">
          <CardSkeleton lines={5} />
        </div>
        <div className="lg:col-span-7 space-y-3">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
      </div>
    ) : tab === 'blog' ? (
      <div className="flex flex-col lg:flex-row gap-4">
        <div className="w-full lg:w-[390px] flex-shrink-0">
          <TableSkeleton rows={6} cols={2} />
        </div>
        <div className="flex-1 min-w-0">
          <CardSkeleton lines={6} />
        </div>
      </div>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
    )}
    <span className="sr-only">Loading content...</span>
  </div>
);

export const InlineLoader: React.FC<{ label?: string; className?: string }> = ({
  label = 'Loading...',
  className = '',
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`inline-flex items-center gap-2 text-xs text-slate-500 ${className}`}
  >
    <CircularSpinner size="sm" label={label} className="text-teal-700" />
    <span>{label}</span>
  </div>
);

export const RefreshIndicator: React.FC<{ refreshing: boolean; label?: string }> = ({
  refreshing,
  label = 'Updating...',
}) => {
  if (!refreshing) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-[11px] font-medium text-teal-800"
    >
      <CircularSpinner size="xs" label={label} className="text-teal-700" />
      <span>{label}</span>
    </span>
  );
};

export interface UploadProgressProps {
  progress: number;
  status: 'uploading' | 'processing' | 'done' | 'error';
  fileName?: string;
  error?: string | null;
  onRetry?: () => void;
}

export const UploadProgress: React.FC<UploadProgressProps> = ({
  progress,
  status,
  fileName,
  error,
  onRetry,
}) => (
  <div className="w-full rounded-xl border border-slate-200 bg-white p-3.5 space-y-2" role="status" aria-live="polite">
    <div className="flex items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        {status === 'uploading' || status === 'processing' ? (
          <CircularSpinner size="sm" className="text-teal-700" />
        ) : status === 'done' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
        )}
        <span className="font-medium text-slate-800 truncate">
          {status === 'uploading'
            ? `Uploading${fileName ? ` ${fileName}` : ''}...`
            : status === 'processing'
            ? 'Processing image...'
            : status === 'done'
            ? 'Upload complete'
            : 'Upload failed'}
        </span>
      </div>
      {(status === 'uploading' || status === 'processing') && (
        <span className="admin-num text-[11px] font-semibold text-teal-700 flex-shrink-0">
          {Math.min(100, Math.max(0, Math.round(progress)))}%
        </span>
      )}
    </div>

    {(status === 'uploading' || status === 'processing') && (
      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full bg-teal-600 rounded-full transition-[width] duration-150 ease-out"
          style={{ width: `${Math.min(100, Math.max(4, Math.round(progress)))}%` }}
        />
      </div>
    )}

    {status === 'error' && (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span className="text-xs text-rose-600">{error || 'Could not upload image.'}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        )}
      </div>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  offline?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
}> = ({ title, message, offline = false, onRetry, retrying = false }) => (
  <div
    role="alert"
    className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3 max-w-md mx-auto"
  >
    <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto text-rose-600">
      {offline ? <WifiOff className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
    </div>
    <div className="space-y-1">
      <h3 className="text-sm font-semibold text-slate-900">
        {title || (offline ? 'No internet connection' : 'Could not load data')}
      </h3>
      <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
    </div>
    {onRetry && (
      <LoadingButton
        variant="secondary"
        loading={retrying}
        loadingText="Retrying..."
        icon={<RefreshCw className="w-3.5 h-3.5" />}
        onClick={onRetry}
      >
        Try Again
      </LoadingButton>
    )}
  </div>
);

export const SlowNetworkNotice: React.FC<{ show: boolean }> = ({ show }) => {
  if (!show) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-900 flex items-center gap-2"
    >
      <CircularSpinner size="xs" className="text-amber-700" />
      <span>This is taking a little longer than expected. Please hold on...</span>
    </div>
  );
};
