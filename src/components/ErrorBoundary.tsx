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
      message: error.message || 'حدث خطأ غير متوقع',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#0D1110] p-6"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 text-center space-y-4">
            <h1 className="text-xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
              تعذر إتمام العملية
            </h1>
            <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
              حدث خلل أثناء الاتصال بقاعدة البيانات أو معالجة الطلب. يرجى إعادة تحميل التطبيق والمحاولة مرة أخرى.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#0F6E52] text-white font-medium text-sm hover:bg-[#0C5A43] transition-colors cursor-pointer"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
