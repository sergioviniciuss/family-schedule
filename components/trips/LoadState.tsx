import { Button } from '@/components/ui/Button';

interface LoadStateProps {
  error: string | null;
  onRetry: () => void;
}

export const LoadState = ({ error, onRetry }: LoadStateProps) =>
  error ? (
    <div role="alert" className="py-8 text-center">
      <p>{error}</p>
      <Button type="button" variant="outline" className="mt-4 h-11" onClick={onRetry}>
        Try again
      </Button>
    </div>
  ) : (
    <p className="py-8 text-center">Loading...</p>
  );
