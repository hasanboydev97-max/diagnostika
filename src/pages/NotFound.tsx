import { useNavigate, useLocation } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../components/ui';

/** Mavjud bo'lmagan manzil: jimgina bosh sahifaga otib yubormaymiz — nima bo'lganini aytamiz */
export default function NotFound() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-6">
      <EmptyState
        icon={<Compass className="h-6 w-6" />}
        title="Bu sahifa topilmadi"
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => navigate('/')}>Bosh sahifaga</Button>
            <Button variant="secondary" onClick={() => navigate(-1)}>Orqaga qaytish</Button>
          </div>
        }
      >
        <span className="break-all font-medium text-graphite">{pathname}</span> manzilida sahifa yo'q. Havola eskirgan yoki xato yozilgan bo'lishi mumkin.
      </EmptyState>
    </main>
  );
}
