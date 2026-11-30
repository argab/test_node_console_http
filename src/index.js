import { createInterface } from 'node:readline/promises';
import { stat } from 'node:fs/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const REQUEST_COUNT = 10;
const REQUEST_TIMEOUT_MS = 30_000;
const BYTES_PER_MIB = 1024 ** 2;
const BYTES_PER_KIB = 1024;
const DEFAULT_IMAGE_PROJECT_PATH = 'assets/sample-download.png';
const DEFAULT_IMAGE_FILE_PATH = fileURLToPath(
  new URL('../assets/sample-download.png', import.meta.url),
);
const DEFAULT_IMAGE_URL =
  'https://raw.githubusercontent.com/argab/test_node_console_http/main/assets/sample-download.png';

function parseUrl(value) {
  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error('Укажите корректный URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Поддерживаются только URL с протоколом HTTP или HTTPS.');
  }

  return url;
}

async function downloadOnce(url, requestNumber) {
  const startedAt = process.hrtime.bigint();
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    // Close the response body before reporting the HTTP error.
    await response.body?.cancel();
    throw new Error(`Запрос ${requestNumber}: сервер вернул HTTP ${response.status}.`);
  }

  let bytes = 0;

  if (response.body) {
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
    }
  }

  const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
  return { bytes, durationSeconds };
}

async function main() {
  const imageInfo = await stat(DEFAULT_IMAGE_FILE_PATH);

  console.log('Тестовое изображение по умолчанию:');
  console.log(`  Файл в проекте: ${DEFAULT_IMAGE_PROJECT_PATH}`);
  console.log(`  Полный путь: ${DEFAULT_IMAGE_FILE_PATH}`);
  console.log('  Формат: PNG');
  console.log('  Размер изображения: 1024 × 683 px');
  console.log(
    `  Размер файла: ${(imageInfo.size / BYTES_PER_KIB).toFixed(1)} KiB (${imageInfo.size.toLocaleString('ru-RU')} байт)`,
  );
  console.log(`  URL загрузки: ${DEFAULT_IMAGE_URL}`);
  console.log('Ответы замера читаются в памяти и не сохраняются на диск.\n');

  const terminal = createInterface({ input: stdin, output: stdout });
  const input = await terminal.question(
    'Введите URL для замера или нажмите Enter, чтобы использовать изображение выше.\nURL: ',
  );
  terminal.close();
  const url = parseUrl(input.trim() || DEFAULT_IMAGE_URL);

  if (!input.trim()) {
    console.log('Используется изображение по умолчанию.');
  }
  let totalBytes = 0;
  let totalRequestSeconds = 0;
  const measurementStartedAt = process.hrtime.bigint();

  for (let index = 1; index <= REQUEST_COUNT; index += 1) {
    const result = await downloadOnce(url, index);
    totalBytes += result.bytes;
    totalRequestSeconds += result.durationSeconds;
    console.log(
      `Запрос ${index}/${REQUEST_COUNT}: ${(result.bytes / BYTES_PER_MIB).toFixed(2)} MiB за ${result.durationSeconds.toFixed(2)} с`,
    );
  }

  const totalElapsedSeconds = Number(process.hrtime.bigint() - measurementStartedAt) / 1e9;
  const averageRequestSeconds = totalRequestSeconds / REQUEST_COUNT;
  const averageSpeedMiBPerSecond = totalBytes / BYTES_PER_MIB / totalElapsedSeconds;

  console.log('\nРезультат:');
  console.log(`Среднее время запроса: ${averageRequestSeconds.toFixed(2)} с`);
  console.log(`Всего скачано: ${(totalBytes / BYTES_PER_MIB).toFixed(2)} MiB`);
  console.log(`Средняя скорость загрузки: ${averageSpeedMiBPerSecond.toFixed(2)} MiB/s`);
}

main().catch((error) => {
  console.error(`Ошибка: ${error.message}`);
  process.exitCode = 1;
});
