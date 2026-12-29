"use client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert">
      <p>No se pudo cargar esta página. · This page could not load.</p>
      <button type="button" onClick={() => retry()} className="mt-4 border border-rule px-4 py-2">
        Reintentar · Try again
      </button>
    </div>
  );
}
