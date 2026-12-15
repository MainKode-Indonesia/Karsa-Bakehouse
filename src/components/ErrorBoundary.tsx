import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi gangguan saat memuat halaman.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] text-[#1C1917] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E5E0D8] p-8 rounded-xl space-y-4">
            <h2 className="text-2xl font-medium">Terjadi Gangguan Sistem</h2>
            <p className="text-sm text-[#686259] leading-relaxed">
              Aplikasi mengalami kendala tak terduga saat memproses data. Silakan muat ulang
              halaman untuk melanjutkan.
            </p>
            <div className="p-3 bg-[#F2EFE9] rounded-lg text-xs font-mono text-[#1C1917] break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#3E2723] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2C1B18] transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
