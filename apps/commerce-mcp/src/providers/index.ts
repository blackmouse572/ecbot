import type { Provider } from "../shop";
import { haravan } from "./haravan";
import { pancake } from "./pancake";
import { sapo } from "./sapo";

// Each provider is served under /<id>/. Adding a platform is a new file
// here and an ECCHO toolkit entry in apps/api pointing at /<id>.
export const providers: Provider[] = [sapo, pancake, haravan];

export function findProvider(id: string): Provider | undefined {
  return providers.find((p) => p.id === id);
}
