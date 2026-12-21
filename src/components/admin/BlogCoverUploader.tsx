import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, AlertCircle } from 'lucide-react';
import { adminApi, ApiRequestError } from '../../lib/apiClient';
import { CircularSpinner, UploadProgress } from './AdminLoading';

interface BlogCoverUploaderProps {
  token: string;
  imageUrl: string;
  onChange: (nextUrl: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export const BlogCoverUploader: React.FC<BlogCoverUploaderProps> = ({
  token,
  imageUrl,
  onChange,
  onUploadingChange,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<(() => void) | null>(null);
  const lastFileRef = useRef<File | null>(null);

  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'processing' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isBusy = phase === 'uploading' || phase === 'processing';

  useEffect(() => {
    onUploadingChange?.(isBusy);
  }, [isBusy, onUploadingChange]);

  useEffect(() => {
    return () => {
      abortRef.current?.();
    };
  }, []);

  const handleFile = async (file: File) => {
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setPhase('error');
      setError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setPhase('error');
      setError('Image must be 5 MB or smaller.');
      return;
    }

    lastFileRef.current = file;
    setFileName(file.name);
    setProgress(4);
    setPhase('uploading');

    const { promise, abort } = adminApi.uploadBlogCoverWithProgress(
      token,
      file,
      (pct, nextPhase) => {
        setProgress(pct);
        setPhase(nextPhase);
      }
    );
    abortRef.current = abort;

    try {
      const res = await promise;
      setProgress(100);
      setPhase('done');
      onChange(res.image_url);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'ABORTED') {
        setPhase('idle');
        setProgress(0);
        return;
      }
      setPhase('error');
      setError(err instanceof Error ? err.message : 'Cover image upload failed.');
    } finally {
      abortRef.current = null;
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRetry = () => {
    if (lastFileRef.current) {
      void handleFile(lastFileRef.current);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />

      {imageUrl && !isBusy ? (
        <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
          <img
            src={imageUrl}
            alt="Article cover preview"
            className="w-full h-44 object-cover"
          />
          <div className="p-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-600 truncate">
              {phase === 'done' ? 'Upload complete — ready to publish' : 'Cover image uploaded'}
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                Replace
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setError(null);
                  setPhase('idle');
                  setProgress(0);
                  onChange('');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : isBusy ? (
        <UploadProgress
          progress={progress}
          status={phase === 'processing' ? 'processing' : 'uploading'}
          fileName={fileName}
        />
      ) : (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={`w-full rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 ${dragging
            ? 'border-teal-600 bg-teal-50/60'
            : 'border-slate-200 bg-slate-50/60 hover:border-teal-500/60 hover:bg-teal-50/30'
            } disabled:opacity-60`}
        >
          <ImagePlus className="w-6 h-6 text-slate-400" />
          <div className="text-xs font-medium text-slate-800">
            Click to upload or drag &amp; drop cover image
          </div>
          <div className="text-[11px] text-slate-500">JPEG, PNG, or WebP · Max 5 MB</div>
        </button>
      )}

      {phase === 'error' && error && (
        lastFileRef.current ? (
          <UploadProgress
            progress={progress}
            status="error"
            fileName={fileName}
            error={error}
            onRetry={handleRetry}
          />
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-rose-600" role="alert">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )
      )}

      {isBusy && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <CircularSpinner size="xs" className="text-teal-700" />
          <span>Please wait for the image upload to finish before saving.</span>
        </div>
      )}
    </div>
  );
};
