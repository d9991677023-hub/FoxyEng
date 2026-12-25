import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { exportDatabaseBackup, triggerBackupDownload } from '@/core/db/backup';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  backupStatus: 'idle' | 'saving' | 'saved' | 'failed';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    backupStatus: 'idle',
  };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Неизвестная ошибка интерфейса',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[FoxyEng ErrorBoundary]', error, info.componentStack);
  }

  private handleEmergencyBackup = async (): Promise<void> => {
    this.setState({ backupStatus: 'saving' });
    try {
      const { json } = await exportDatabaseBackup();
      triggerBackupDownload(json);
      this.setState({ backupStatus: 'saved' });
    } catch {
      this.setState({ backupStatus: 'failed' });
    }
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { errorMessage, backupStatus } = this.state;

    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
        <Card className="w-full max-w-md space-y-4 rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--destructive-soft)] text-destructive">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              Что-то пошло не так
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Произошла ошибка интерфейса. Ваш прогресс в базе браузера не пострадал — при желании
              сначала сохраните резервную копию, а затем перезагрузите приложение.
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-border bg-muted/60 px-3 py-2 text-left font-mono text-[11px] break-words text-muted-foreground">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <Button
              size="lg"
              onClick={this.handleReload}
              className="pressable min-h-12 w-full rounded-xl text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" />
              Перезагрузить приложение
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={backupStatus === 'saving'}
              onClick={() => void this.handleEmergencyBackup()}
              className="pressable min-h-12 w-full rounded-xl text-sm font-semibold"
            >
              <Download className="h-4 w-4" />
              {backupStatus === 'saved'
                ? 'Резервная копия скачана'
                : backupStatus === 'failed'
                  ? 'Не удалось выгрузить бэкап'
                  : 'Скачать бэкап (JSON)'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}
