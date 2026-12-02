import type { PerformanceScenarioKey, PerformanceScenarioMeta } from '@fluxdown/benchmark';

import { reactPerformanceBenchmark } from '@fluxdown/benchmark';
import { useId } from 'react';

import { useLocale } from '../../../hooks';
import { COPY } from './consts';
import styles from './index.module.scss';

const formatMs = (value: number): string => {
  return `${value.toFixed(2)} ms`;
};

const formatKb = (bytes: number): string => {
  return `${(bytes / 1024).toFixed(2)} kB`;
};

const getScenarioChunks = (
  scenarios: PerformanceScenarioMeta[],
  key: PerformanceScenarioKey,
): number => {
  return scenarios.find((scenario) => scenario.key === key)?.chunks ?? 0;
};

export const PerformanceBenchmark = () => {
  const { lang } = useLocale();

  const runtimeCaptionId = useId();

  const bundleCaptionId = useId();

  const profilesCaptionId = useId();

  const labels = COPY[lang];

  const { libraries, meta } = reactPerformanceBenchmark;

  const longChunks = getScenarioChunks(meta.scenarios, 'longStream');

  const mediumChunks = getScenarioChunks(meta.scenarios, 'mediumStream');

  const mathHtmlChunks = getScenarioChunks(meta.scenarios, 'mathHtmlStream');

  const runtimeRows = [
    {
      label: labels.scenarios.longStreamTotal,
      detail: labels.chunks(longChunks),
      highlight: true,
      values: libraries.map((library) => library.metrics.streaming.longStream.totalMs),
    },
    {
      label: labels.scenarios.longStreamP95,
      detail: labels.chunks(longChunks),
      highlight: false,
      values: libraries.map((library) => library.metrics.streaming.longStream.p95Ms),
    },
    {
      label: labels.scenarios.mediumStreamTotal,
      detail: labels.chunks(mediumChunks),
      highlight: false,
      values: libraries.map((library) => library.metrics.streaming.mediumStream.totalMs),
    },
    {
      label: labels.scenarios.mediumStreamP95,
      detail: labels.chunks(mediumChunks),
      highlight: false,
      values: libraries.map((library) => library.metrics.streaming.mediumStream.p95Ms),
    },
    {
      label: labels.scenarios.mathHtmlStreamTotal,
      detail: labels.chunks(mathHtmlChunks),
      highlight: false,
      values: libraries.map((library) => library.metrics.streaming.mathHtmlStream.totalMs),
    },
    {
      label: labels.scenarios.coldFull,
      detail: `${meta.coldRunsPerRound}×`,
      highlight: true,
      values: libraries.map((library) => library.metrics.coldFull.medianMs),
    },
  ];

  const bundleRows = [
    {
      label: labels.bundleRows.brotli,
      highlight: true,
      values: libraries.map((library) => library.metrics.bundle.brotliBytes),
      format: formatKb,
      highlightMin: true,
    },
    {
      label: labels.bundleRows.gzip,
      highlight: false,
      values: libraries.map((library) => library.metrics.bundle.gzipBytes),
      format: formatKb,
      highlightMin: true,
    },
    {
      label: labels.bundleRows.raw,
      highlight: false,
      values: libraries.map((library) => library.metrics.bundle.rawBytes),
      format: formatKb,
      highlightMin: true,
    },
    {
      label: labels.bundleRows.lazy,
      highlight: false,
      values: libraries.map((library) => library.metrics.bundle.lazyBytes),
      format: (bytes: number, index: number) => {
        const chunks = libraries[index]?.metrics.bundle.lazyChunks ?? 0;

        if (chunks === 0) {
          return labels.lazyNone;
        }

        return `${formatKb(bytes)} (${chunks})`;
      },
      highlightMin: false,
    },
  ];

  return (
    <>
      <p>
        {lang === 'zh'
          ? `React ${meta.frameworkVersion}（production）+ JSDOM ${meta.environment.jsdom}，Node ${meta.environment.node}；${meta.rounds} 轮正反交叉测试取中位数，快照生成日期 ${meta.date}。表头为各库的 npm 版本。`
          : `React ${meta.frameworkVersion} (production) + JSDOM ${meta.environment.jsdom} on Node ${meta.environment.node}; median across ${meta.rounds} interleaved forward/reverse rounds, snapshot ${meta.date}. Headers show npm package versions.`}
      </p>

      <figure
        className={`${styles.benchmark} rp-not-doc`}
        data-demo="performance-benchmark-runtime"
      >
        <figcaption id={runtimeCaptionId}>{labels.runtimeTitle}</figcaption>
        <div className={styles.frame}>
          <div className={styles.scroll}>
            <table className={styles.table} aria-labelledby={runtimeCaptionId}>
              <thead>
                <tr>
                  <th scope="col">{labels.metric}</th>
                  {libraries.map((library) => (
                    <th key={library.id} scope="col">
                      {library.name}
                      <small>{library.version}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runtimeRows.map((row) => {
                  const best = Math.min(...row.values);

                  return (
                    <tr key={row.label} className={row.highlight ? styles.highlight : undefined}>
                      <th scope="row">
                        {row.label}
                        <small>{row.detail}</small>
                      </th>
                      {libraries.map((library, index) => (
                        <td key={library.id} data-best={row.values[index] === best}>
                          {formatMs(row.values[index] ?? 0)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </figure>

      <figure className={`${styles.benchmark} rp-not-doc`} data-demo="performance-benchmark-bundle">
        <figcaption id={bundleCaptionId}>{labels.bundleTitle}</figcaption>
        <div className={styles.frame}>
          <div className={styles.scroll}>
            <table className={styles.table} aria-labelledby={bundleCaptionId}>
              <thead>
                <tr>
                  <th scope="col">{labels.metric}</th>
                  {libraries.map((library) => (
                    <th key={library.id} scope="col">
                      {library.name}
                      <small>{library.version}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bundleRows.map((row) => {
                  const best = Math.min(...row.values);

                  return (
                    <tr key={row.label} className={row.highlight ? styles.highlight : undefined}>
                      <th scope="row">{row.label}</th>
                      {libraries.map((library, index) => (
                        <td
                          key={library.id}
                          data-best={row.highlightMin ? row.values[index] === best : undefined}
                        >
                          {row.format(row.values[index] ?? 0, index)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </figure>

      <figure
        className={`${styles.benchmark} rp-not-doc`}
        data-demo="performance-benchmark-profiles"
      >
        <figcaption id={profilesCaptionId}>{labels.profilesTitle}</figcaption>
        <div className={styles.frame}>
          <div className={styles.scroll}>
            <table
              className={`${styles.table} ${styles.profiles}`}
              aria-labelledby={profilesCaptionId}
            >
              <thead>
                <tr>
                  <th scope="col">{labels.library}</th>
                  <th scope="col">{labels.version}</th>
                  <th scope="col">{labels.streaming}</th>
                  <th scope="col">{labels.profile}</th>
                </tr>
              </thead>
              <tbody>
                {libraries.map((library) => (
                  <tr key={library.id}>
                    <th scope="row">{library.name}</th>
                    <td>{library.version}</td>
                    <td>{library.streamingAware ? labels.yes : labels.no}</td>
                    <td>{library.profile}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </figure>
    </>
  );
};
