const HWP_TIMEOUT_MS = 120_000;

export function convertHwpInWorker(
  file: File,
  onStatus?: (msg: string) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let finished = false;

    const finish = (error: Error | null, result?: string) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      if (worker) worker.terminate();
      if (error) reject(error);
      else resolve(result || '');
    };

    try {
      worker = new Worker(new URL('./hwp.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event) => {
        const data = event.data || {};
        if (data.type === 'status') onStatus?.(data.message);
        else if (data.type === 'done') finish(null, data.text);
        else if (data.type === 'error') finish(new Error(data.message));
      };
      worker.onerror = (event) => {
        finish(new Error(`HWP 변환 오류: ${event.message || '알 수 없는 오류'}`));
      };
      timer = setTimeout(() => {
        finish(new Error('HWP 변환 시간이 너무 오래 걸려 작업을 중단했습니다.'));
      }, HWP_TIMEOUT_MS);
      worker.postMessage({ file });
    } catch (error) {
      finish(error instanceof Error ? error : new Error('Worker 초기화 실패'));
    }
  });
}
