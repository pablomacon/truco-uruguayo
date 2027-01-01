# Truco Uruguayo (1 vs 1)

Juego de **Truco Uruguayo** 1 contra 1 contra la IA, construido con **React + TypeScript + Vite** y motor de reglas desacoplado.

## Características
- Mazo español de 40 cartas con **muestra**, **piezas** (`2 > 4 > 5 > 11 > 10`) y **alcahuete** (`12` reemplazando muestra pieza).
- **Flor obligatoria** (que anula el envido si el rival tiene flor), *Contraflor* y *Contraflor al resto*.
- **Envido**, *Real Envido* y *Falta Envido* (incluyendo *"el envido está primero"* durante el truco).
- **Truco**, *Retruco*, *Vale cuatro*, *irse al mazo* y reglas tradicionales de **pardas**.
- Partida a **40 puntos** (20 malas + 20 buenas) con anotador de **fósforos**.
- **Historial y Mentiras**: registro completo de cada jugada y mano (con respaldo en memoria si `localStorage` está bloqueado), detector heurístico de mentiras y exportación en **JSON** / **CSV**.

## Cómo ejecutarlo en tu computadora
```bash
git clone https://github.com/pablomacon/truco-uruguayo.git
cd truco-uruguayo
npm install
npm run dev
```

Luego abrí `http://localhost:5173/` en tu navegador.

## Scripts
- `npm run dev` — servidor de desarrollo.
- `npm run build` — chequeo TypeScript y build de producción.
- `npm test` — tests unitarios con Vitest.
- `npm run lint` — linter con Oxlint.
