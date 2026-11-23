import { describe, expect, it, vi } from 'vitest';
import { loadClassifier } from './index';

vi.mock('./teachable', () => ({
  TeachableMachineClassifier: {
    load: vi.fn(async (baseUrl: string) => {
      if (baseUrl.includes('kapot')) throw new Error('weights.bin ontbreekt');
      return { kind: 'teachable-machine', classes: ['hond', 'lege-muur'], predict: vi.fn() };
    }),
  },
}));

const respond = (body: string, status = 200) =>
  vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;

describe('loadClassifier', () => {
  it('gebruikt het echte model als metadata.json geldige labels heeft', async () => {
    const fetchFn = respond(JSON.stringify({ labels: ['hond', 'lege-muur'] }));
    const { classifier, fallbackReason } = await loadClassifier({ modelBaseUrl: '/model/', fetchFn });
    expect(classifier.kind).toBe('teachable-machine');
    expect(fallbackReason).toBeUndefined();
    expect(fetchFn).toHaveBeenCalledWith('/model/metadata.json', { cache: 'no-cache' });
  });

  it('valt terug op het nepmodel als er geen model is (404)', async () => {
    const result = await loadClassifier({ modelBaseUrl: '/model/', fetchFn: respond('Not found', 404) });
    expect(result.classifier.kind).toBe('mock');
    expect(result.fallbackReason).toMatch(/Nog geen model/);
  });

  it('valt terug op het nepmodel als de host index.html teruggeeft in plaats van JSON', async () => {
    const result = await loadClassifier({ modelBaseUrl: '/model/', fetchFn: respond('<!doctype html>') });
    expect(result.classifier.kind).toBe('mock');
  });

  it('valt terug op het nepmodel als metadata.json minder dan 2 labels heeft', async () => {
    const result = await loadClassifier({
      modelBaseUrl: '/model/',
      fetchFn: respond(JSON.stringify({ labels: ['hond'] })),
    });
    expect(result.classifier.kind).toBe('mock');
  });

  it('valt terug op het nepmodel als het model zelf niet laadt', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await loadClassifier({
      modelBaseUrl: '/kapot/',
      fetchFn: respond(JSON.stringify({ labels: ['hond', 'lege-muur'] })),
    });
    expect(result.classifier.kind).toBe('mock');
    expect(result.fallbackReason).toMatch(/kon niet geladen worden/);
    error.mockRestore();
  });

  it('?mock forceert het nepmodel zonder iets op te halen', async () => {
    const fetchFn = respond('{}');
    const result = await loadClassifier({ modelBaseUrl: '/model/', forceMock: true, fetchFn });
    expect(result.classifier.kind).toBe('mock');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
