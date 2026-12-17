import { useState } from "react";

/**
 * Executa `onChange` durante a renderização quando algum valor de `dependencies` muda.
 *
 * É o padrão recomendado pelo React para ajustar estado a partir de props
 * ("adjusting state when a prop changes"), substituindo
 * `useEffect(() => setAlgumaCoisa(prop), [prop])`, que causa uma renderização
 * extra e é sinalizado pelo lint `react-hooks/set-state-in-effect`.
 *
 * Não é executado na primeira renderização: use o valor inicial do useState para isso.
 */
export function useSyncOnChange(dependencies: readonly unknown[], onChange: () => void) {
  const [previousDependencies, setPreviousDependencies] = useState(dependencies);

  const hasChanged =
    dependencies.length !== previousDependencies.length ||
    dependencies.some(
      (dependency, dependencyIndex) => !Object.is(dependency, previousDependencies[dependencyIndex])
    );

  if (hasChanged) {
    setPreviousDependencies(dependencies);
    onChange();
  }
}
