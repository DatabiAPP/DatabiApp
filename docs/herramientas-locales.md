# Herramientas opcionales de desarrollo local

Ejecuta estos comandos desde la raíz del monorepo. Las herramientas se instalan en tu equipo, no como dependencias del proyecto.

En Copilot, usa [`/start-workday`](../.github/skills/start-workday/SKILL.md) para revisar la rama, los cambios locales, Node, pnpm y la presencia de los `.env`; comprobar Playwright CLI y actualizar el grafo si Graphify está disponible. No instala herramientas ni arranca la app.

## Playwright CLI: comprobar la interfaz

Instala el [CLI de Playwright](https://github.com/microsoft/playwright-cli) y Chromium una vez:

```powershell
npm install -g @playwright/cli
playwright-cli install-browser chromium
```

Si PowerShell bloquea `playwright-cli.ps1`, usa `playwright-cli.cmd`. Arranca la app con `pnpm dev` según el [README](../README.md#cómo-correrlo-en-vs-code). En otra terminal:

```powershell
playwright-cli open http://localhost:3000
playwright-cli snapshot
```

El snapshot muestra los elementos y sus referencias. Usa `playwright-cli click e12`, sustituyendo `e12` por la referencia del elemento que quieras probar. Vuelve a tomar un snapshot después de navegar o cambiar el estado de la pantalla.

Para revisar regresiones, recorre el flujo afectado antes y después del cambio con el mismo navegador, tamaño de ventana y datos de prueba. Si necesitas capturas, cambia el nombre para distinguir ambas:

```powershell
playwright-cli screenshot --filename .playwright-cli\antes.png
playwright-cli close
```

Git ignora las salidas guardadas dentro de `.playwright-cli/`. No subas capturas con datos reales ni archivos de sesión; si guardas evidencia en otra ruta, verifica que esté ignorada antes de hacer commit.

## Graphify: explorar el código

Instala el paquete de Python (el nombre termina en dos `y`):

```powershell
python -m pip install graphifyy
graphify --help
```

Si no se reconoce `graphify`, agrega al `PATH` la carpeta `Scripts` de la instalación de Python que usaste y abre una terminal nueva.

Genera un grafo local solo del código, sin usar servicios de IA:

```powershell
graphify extract . --code-only --no-cluster
graphify cluster-only . --no-label
```

Consulta `graphify-out\GRAPH_REPORT.md` para el resumen o abre `graphify-out\graph.html` en el navegador. También puedes usar `graphify explain "NombreDelSimbolo"` con un símbolo real. Verifica las relaciones en el código fuente antes de tomar decisiones a partir del grafo.

Después de cambiar de rama o traer cambios de código, ejecuta `graphify update .` para refrescarlo. Git ignora `graphify-out/`: cada colaborador genera su propia copia y no necesita instalar hooks ni subir el grafo.
