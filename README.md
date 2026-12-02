# Cámara VRP 8" · Visor 3D, VR y AR

Visor web de la cámara de la estación reguladora de presión (plano VRP6-8PUL, Av. El Rincón y Av. Boyacá).
Al tocar cada accesorio se ve su nombre, diámetro, material, conexión y cantidad.
Está hecho con HTML, CSS y JavaScript ([three.js](https://threejs.org) + WebXR) y no necesita compilación.

## Estructura

```
index.html            Página principal
css/estilos.css       Estilos (escritorio y celular)
js/main.js            Escena, selección y modos VR / AR / Cardboard
js/modelo.js          Modelo 3D construido con las cotas del plano
js/etiquetas.js       Globos numerados y ficha flotante en 3D
data/accesorios.json  Datos de cada accesorio (se pueden editar sin tocar el código)
serve.py              Servidor local para pruebas
iniciar_servidor.bat  Doble clic para abrir el visor en el equipo
```

## Probar en el computador

Haz doble clic en `iniciar_servidor.bat`, o en una terminal:

```powershell
python serve.py 8080
```

Luego abre http://localhost:8080. La página no funciona si se abre el `index.html` con doble clic,
porque el navegador bloquea la lectura del JSON desde el disco.

## Modos de visualización

| Modo | Dónde funciona | Cómo se usa |
|---|---|---|
| Normal | Cualquier navegador | Arrastrar para girar, pellizco/rueda para acercar, tocar una pieza |
| **Entrar en VR** | Meta Quest (navegador), Android con Chrome y visor | Quedas dentro de la cámara a escala 1:1. Apunta con el control y presiona el gatillo, o mira una pieza 1.5 s. El botón lateral (grip) cambia los muros |
| **Ver en AR** | Android con Chrome y ARCore | Apunta al piso o a una mesa, toca para ubicar. Escalas 1:20, 1:10 y 1:1 |
| **AR con cámara** | Cualquier celular con cámara, también iPhone y celulares sin ARCore | La maqueta aparece sobre la imagen de la cámara y se mantiene en su sitio al girar el celular. Arrastra para girarla, pellizca para cambiar la escala (de 1:33 a 1:1, o con el botón 1:20, 1:10, 1:5, 1:2 y 1:1), toca una pieza. No se ancla a la mesa ni responde al caminar |
| **Visor Cardboard** | Cualquier celular, también iPhone | Pantalla dividida con giroscopio. Mira una pieza 1.5 s o toca la pantalla |

Los modos VR y AR exigen **HTTPS**; GitHub Pages y ngrok ya lo dan. En iPhone, Safari no soporta WebXR,
así que allí se usa el modo normal o el visor Cardboard.

## Publicar en GitHub Pages (link fijo)

> El repositorio debe ser **público** en una cuenta gratuita de GitHub, así que cualquiera con el link
> podrá ver el modelo y los datos. Confirma que el proyecto lo permite antes de publicarlo.

### Opción A · Sin instalar nada (desde el navegador)

1. Entra a https://github.com e inicia sesión (o crea la cuenta).
2. **New repository** → nombre, por ejemplo `camara-vrp-8` → **Public** → **Create repository**.
3. En el repositorio, **Add file → Upload files** y arrastra el *contenido* de esta carpeta
   (`index.html`, `.nojekyll`, `css`, `js`, `data`…). No hace falta subir `.claude`.
4. **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, rama **main**, carpeta **/(root)** → **Save**.
5. En uno o dos minutos el visor queda en `https://<tu-usuario>.github.io/camara-vrp-8/`.

Para actualizarlo, vuelve a subir los archivos que cambiaron.

### Opción B · Con Git (para actualizar con un comando)

Requiere instalar Git y GitHub CLI:

```powershell
winget install --id Git.Git -e
```

```powershell
winget install --id GitHub.cli -e
```

Luego, en esta carpeta (una sola vez):

```powershell
gh auth login
```

```powershell
git init -b main; git add .; git commit -m "Visor cámara VRP 8"; gh repo create camara-vrp-8 --public --source . --push
```

Después activa Pages como en el paso 4 de la opción A. Para publicar cambios:

```powershell
git add .; git commit -m "Actualización"; git push
```

## Alternativa temporal: ngrok

1. Instala ngrok (`winget install --id Ngrok.Ngrok -e`) y crea una cuenta gratuita en https://ngrok.com.
2. Copia tu authtoken del panel de ngrok y ejecútalo una vez: `ngrok config add-authtoken <TU_TOKEN>`.
3. Con el servidor local encendido, en otra terminal: `ngrok http 8080`.
4. Abre en el celular el link `https://….ngrok-free.app` que aparece (la primera vez muestra un aviso: **Visit Site**).

El link funciona solo mientras el computador y los dos comandos estén activos, y cambia cada vez.

## Editar los datos

Todo el texto de las fichas está en `data/accesorios.json`. Cada accesorio tiene `id`, `numero`, `nombre`,
`diametro`, `material`, `conexion`, `cantidad` y `descripcion`; los campos vacíos no se muestran.
El `id` relaciona cada registro con su pieza en `js/modelo.js`.

## Notas del modelo

- Está construido con primitivas de three.js a partir de las cotas del plano (planta, cortes A-A y B-B).
  Las formas de las válvulas son representativas; según la nota 11 del plano, las medidas finales dependen del proveedor.
- El niple bridado de 0.20 m entre la tee y la válvula de 8" aparece en el dibujo pero no en el cuadro de
  accesorios. Se muestra en la lista de "Otros elementos".
- En la planta del plano los globos llegan hasta el 11; el visor usa la numeración del cuadro de accesorios (1 a 9).
- Si más adelante se modela en Blender, Revit o SketchUp, se puede exportar a `.glb` con un objeto por
  accesorio (por ejemplo `acc_7`) y cargarlo con `GLTFLoader` en lugar de `construirModelo()`.
