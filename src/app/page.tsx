import { ShoeCanvas } from "@/components/configurator/ShoeCanvas";
import { ConfiguratorPanel } from "@/components/configurator/ConfiguratorPanel";

/** Celular: zapato arriba y controles abajo, al alcance del pulgar. Escritorio: lado a lado. */
export default function Home() {
  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden lg:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1 bg-[radial-gradient(ellipse_at_50%_45%,#fdfbf8_0%,#f3efe9_55%,#e6dfd5_100%)]">
        <ShoeCanvas />
        <h1 className="pointer-events-none absolute left-4 top-[max(1rem,env(safe-area-inset-top))] text-lg font-semibold tracking-tight lg:left-8 lg:top-7 lg:text-2xl">
          Diseñá tu chatita
        </h1>
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-muted">
          Arrastrá para girar. Tocá una parte para cambiarla.
        </p>
      </div>
      <ConfiguratorPanel />
    </main>
  );
}
