import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import './i18n';
import App from './App.tsx';
import { queryClient } from './lib/queryClient.ts';
import { startPendingSubmissionSync } from './lib/pendingSubmissions.ts';
import { toast } from 'sonner';

// Internet uzilganda saqlab qo'yilgan test natijalarini aloqa tiklanganda yuborish
startPendingSubmissionSync(count => {
  toast.success(`Internet tiklandi: ${count} ta saqlangan test natijasi yuborildi.`);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
