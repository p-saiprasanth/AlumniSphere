import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-charcoal/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative ${maxWidth} w-full bg-white border border-outline-variant rounded-xl shadow-sm p-6 z-10 animate-fade-in max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-outline-variant">
          <h3 className="text-lg font-semibold font-display text-charcoal">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-charcoal hover:bg-surface-low transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
