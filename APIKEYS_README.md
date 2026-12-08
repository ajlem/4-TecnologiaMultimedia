# API Keys

Este documento indica los puntos del proyecto donde se han **anonimizado** claves de API antes de publicar el repositorio en GitHub.

---

## Dónde se han anonimizado

| Servicio | Placeholder usado | Archivo | Línea |
|---|---|---|---|
| Firebase (Web API Key) | `YOUR_FIREBASE_API_KEY` | `index.html` | 456 |
| Web3Forms (access key) | `YOUR_WEB3FORMS_ACCESS_KEY` | `assets/js/gestionContacto.js` | 38 |
| Web3Forms (access key) | `YOUR_WEB3FORMS_ACCESS_KEY` | `assets/js/gestionContacto.min.js` | 1 (todo el archivo es una sola línea) |

### `index.html` (línea 456)

Dentro del bloque `<script>` que define `window.FIREBASE_CONFIG`:

```js
window.FIREBASE_CONFIG = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "rutasmallorca-1e966.firebaseapp.com",
  projectId: "rutasmallorca-1e966",
  storageBucket: "rutasmallorca-1e966.firebasestorage.app",
  messagingSenderId: "792062742966",
  appId: "1:792062742966:web:4daa7b0da21be6ee8bb117",
  measurementId: "G-P832WJKZ2M"
};
```

Sustituye el placeholder por la `apiKey` de tu propio proyecto de Firebase

> Nota: `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` y `measurementId` identifican el proyecto, si bien no son secretos, deberían ser sustituidos también.

### `assets/js/gestionContacto.js` (línea 38)

```js
formData.append("access_key", "YOUR_WEB3FORMS_ACCESS_KEY");
```

Sustitúyelo por una access key propia generada en <https://web3forms.com/>

### `assets/js/gestionContacto.min.js` (línea 1)

Es la versión minificada del archivo anterior y está cargada por `index.html` en la línea 515. Contiene el mismo literal:

```js
i.append("access_key","YOUR_WEB3FORMS_ACCESS_KEY")
```

Si vuelves a minificar `gestionContacto.js`, el placeholder se propagará automáticamente. Si no, basta con editar ese literal.