// Carga, filtrado y presentación de las rutas de senderismo.

// Caché de rutas
const CACHE_KEY     = 'rutasMallorca_cache';
const CACHE_VERSION = 'v2';               // debe incrementarse si cambia el formato
const CACHE_TTL_MS  = 3 * 24 * 60 * 60 * 1000; // 3 días

function guardarCacheRutas(rutasPropias, rutasPedra) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      version:    CACHE_VERSION,
      timestamp:  Date.now(),
      rutasPropias,
      rutasPedra
    }));
  } catch (e) {
    // localStorage puede no estar disponible.
  }
}

function leerCacheRutas() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.version !== CACHE_VERSION)       return null; // formato antiguo
    if (Date.now() - data.timestamp > CACHE_TTL_MS) return null; // expirado
    return data;
  } catch (e) {
    return null;
  }
}

// Variables globales
let rutas = [];
let rutasCargadas = false;

function esFavoritoSeguro(idRuta) {
  return window.GestorUsuarios ? GestorUsuarios.esFavorito(idRuta) : false;
}

// Mapas de traducción
const dificultadMap = {
  'Easy': 'Fácil', 'Moderate': 'Moderada', 'Hard': 'Difícil', 'Expert': 'Experto',
  'Fácil': 'Fácil', 'Moderada': 'Moderada', 'Difícil': 'Difícil', 'Experto': 'Experto'
};
const tipoMap = {
  'Loop': 'Circular', 'Linear': 'Lineal',
  'Circular': 'Circular', 'Lineal': 'Lineal'
};

const PEDRA_SEC_BASE = 'https://www.pedraensec.online/';

// Gestión de imágenes (WebP y miniaturas)

/** Detección de soporte WebP (resultado cacheado). */
let _webpSupported = null;
function supportsWebP() {
  if (_webpSupported !== null) return Promise.resolve(_webpSupported);
  return new Promise(resolve => {
    const img = new window.Image();
    img.onload = img.onerror = () => {
      _webpSupported = img.width === 1;
      resolve(_webpSupported);
    };
    img.src = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAQAcJZQCdAEO/gHOAAA=';
  });
}

/**
 * Devuelve las URLs de la imagen completa y de su miniatura, usando WebP
 * cuando el navegador lo soporta.
 */
function resolverUrls(urlOriginal, webpOk) {
  if (!urlOriginal) return { full: urlOriginal, thumb: urlOriginal };

  const esJpg = /\.(jpg|jpeg)(\?.*)?$/i.test(urlOriginal);
  if (!esJpg) return { full: urlOriginal, thumb: urlOriginal };

  const base  = urlOriginal.replace(/\.(jpg|jpeg)(\?.*)?$/i, '');
  const dir   = urlOriginal.substring(0, urlOriginal.lastIndexOf('/') + 1);
  const fname = urlOriginal.substring(urlOriginal.lastIndexOf('/') + 1).replace(/\.(jpg|jpeg)(\?.*)?$/i, '');

  const full  = webpOk ? `${base}.webp`             : urlOriginal;
  const thumb = webpOk
    ? `${dir}thumbs/${fname}.webp`
    : `${dir}thumbs/${fname}.jpg`;

  return { full, thumb };
}

/** Crea un <img> que recurre al JPG original si la versión WebP no existe. */
function buildImgElement({ src, fallback, alt, cls, style }) {
  const img = document.createElement('img');
  img.alt   = alt || '';
  if (cls)   img.className = cls;
  if (style) img.style.cssText = style;
  img.src   = src;
  img.onerror = function() {
    if (this.src !== fallback) this.src = fallback;
    this.onerror = null;
  };
  return img;
}

// YouTube
function esUrlYoutube(url) {
  return /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)/.test(url);
}
function youtubeEmbedUrl(url) {
  const m = url.match(/(?:watch\?v=|embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1` : url;
}
function youtubeThumbnail(url) {
  const m = url.match(/(?:watch\?v=|embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? `https://img.youtube.com/vi/${m[1]}/hqdefault.jpg` : '';
}

// subjectOf
function parsearSubjectOf(ruta) {
  const items = ruta.subjectOf
    ? (Array.isArray(ruta.subjectOf) ? ruta.subjectOf : [ruta.subjectOf])
    : [];
  const videos = [];
  let audio = null;
  items.forEach(item => {
    const tipo = item['@type'] || '';
    if (tipo === 'VideoObject' && item.contentUrl) {
      videos.push({ contentUrl: item.contentUrl, thumbnailUrl: item.thumbnailUrl || '', name: item.name || 'Vídeo', description: item.description || '' });
    } else if (tipo === 'AudioObject' && item.contentUrl && !audio) {
      audio = { contentUrl: item.contentUrl, name: item.name || 'Audio', description: item.description || '' };
    }
  });
  return { videos, audio };
}

// Normalización de rutas
function normalizarRuta(r) {
  let ruta = r;
  if (r['@type'] === 'ListItem' && r.item) ruta = r.item;

  // Imágenes
  let imagenes = [];
  if (Array.isArray(ruta.image)) {
    imagenes = ruta.image.map(img => typeof img === 'string' ? img : (img.contentUrl || ''));
  } else if (ruta.image) {
    imagenes = [typeof ruta.image === 'string' ? ruta.image : (ruta.image.contentUrl || '')];
  }

  const { videos, audio } = parsearSubjectOf(ruta);

  // Vídeos legacy
  let videosLegacy = [];
  if (Array.isArray(ruta.video)) videosLegacy = ruta.video;
  else if (ruta.video) videosLegacy = [ruta.video];

  const videosFinales = [...videos];
  videosLegacy.forEach(v => {
    const url = v.contentUrl || (typeof v === 'string' ? v : null);
    if (url && !videosFinales.some(vf => vf.contentUrl === url)) {
      videosFinales.push(typeof v === 'string'
        ? { contentUrl: v, thumbnailUrl: '', name: 'Vídeo' }
        : { contentUrl: v.contentUrl, thumbnailUrl: v.thumbnailUrl || '', name: v.name || 'Vídeo' });
    }
  });

  // Puntos
  let puntos = [];
  if (ruta.itinerary?.geo?.line) {
    puntos = ruta.itinerary.geo.line.split(' ').map(pair => {
      const [lat, lon] = pair.split(',').map(Number);
      return [lon, lat];
    });
  }

  // additionalProperty
  let distancia = 0, duracion = 0, dificultad = '', tipo = '', altitud = null;
  if (Array.isArray(ruta.additionalProperty)) {
    ruta.additionalProperty.forEach(prop => {
      if (!prop.name || !prop.value) return;
      const nombre = prop.name.toLowerCase();
      if (nombre === 'distance') {
        const m = /([\d.,]+)/.exec(prop.value);
        if (m) distancia = parseFloat(m[1].replace(',', '.'));
      } else if (nombre === 'time') {
        const m = /([\d.,]+)/.exec(prop.value);
        if (m) duracion = parseFloat(m[1].replace(',', '.'));
      } else if (nombre === 'technical difficulty') {
        dificultad = dificultadMap[prop.value] || prop.value;
      } else if (nombre === 'trail type') {
        tipo = tipoMap[prop.value] || prop.value;
      } else if (nombre === 'elevation gain') {
        const m = /([\d.,]+)/.exec(prop.value);
        if (m) altitud = parseInt(m[1].replace(',', '.'));
      }
    });
  }

  const nombre = ruta.name || ruta.title || 'Sin título';
  const id = ruta.identifier || ruta['@id'] || nombre;
  const imagen = imagenes.length > 0 ? imagenes[0] : 'https://dynamoprojects.com/wp-content/uploads/2022/12/no-image.jpg';

  return {
    id, nombre, dificultad, km: distancia, duracion, tipo,
    descripcion: ruta.description || '', altitud, imagenes,
    videos: videosFinales, audio, puntos, imagen, esPedraEnSec: false
  };
}

// Carga de rutas
async function cargarRutas() {
  const cache = leerCacheRutas();
  if (cache) {
    console.info('Rutas cargadas desde la caché local');
    rutas = [...cache.rutasPropias, ...cache.rutasPedra];
    document.dispatchEvent(new CustomEvent('rutasCargadas', { detail: rutas }));
    rutasCargadas = true;
    paginaActual = 1;
    renderizarRutas();
    _refrescarRutasEnBackground();
    return;
  }

  const [rutasPropias, rutasPedra] = await Promise.all([
    _fetchRutasPropias(),
    _fetchRutasPedra()
  ]);

  rutas = [...rutasPropias, ...rutasPedra];
  guardarCacheRutas(rutasPropias, rutasPedra);

  document.dispatchEvent(new CustomEvent('rutasCargadas', { detail: rutas }));
  rutasCargadas = true;
  paginaActual = 1;
  renderizarRutas();
}

async function _fetchRutasPropias() {
  try {
    const resp = await fetch('assets/json/rutas.json');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const rutasRaw = Array.isArray(data) ? data : (data.itemListElement || [data]);
    return rutasRaw.map(normalizarRuta);
  } catch (e) {
    console.error('Error cargando rutas propias:', e);
    mostrarErrorGlobal('No se pudieron cargar las rutas. Comprueba tu conexión e inténtalo de nuevo.');
    return [];
  }
}

async function _fetchRutasPedra() {
  try {
    // Se usa la copia local del JSON por restricciones CORS.
    const respLocal = await fetch('/assets/json/rutasotrogrupo.json');
    if (!respLocal.ok) throw new Error(`HTTP ${respLocal.status}`);
    const data = await respLocal.json();
    return procesarPedraEnSec(data);
  } catch (e) {
    console.warn('No se pudo cargar el archivo local de rutas de Pedra en Sec:', e);
    mostrarErrorGlobal('No se pudieron cargar las rutas de Pedra en Sec desde el archivo local.');
    return [];
  }
}

async function _refrescarRutasEnBackground() {
  try {
    const [rutasPropias, rutasPedra] = await Promise.all([
      _fetchRutasPropias(),
      _fetchRutasPedra()
    ]);
    if (rutasPropias.length > 0) {
      guardarCacheRutas(rutasPropias, rutasPedra);
    }
  } catch (e) {
  }
}

function mostrarErrorGlobal(mensaje) {
  const grid = document.getElementById('rutas-grid');
  if (!grid) return;
  grid.innerHTML = `
    <div class="col-12">
      <div class="alert alert-warning d-flex align-items-center gap-3" role="alert">
        <i class="bi bi-exclamation-triangle-fill fs-4 flex-shrink-0" aria-hidden="true"></i>
        <div>
          <strong>Algo salió mal</strong> — ${mensaje}
          <button class="btn btn-sm btn-outline-warning ms-3" onclick="location.reload()">
            <i class="bi bi-arrow-clockwise"></i> Reintentar
          </button>
        </div>
      </div>
    </div>`;
}

function procesarPedraEnSec(data) {
  const rutaMallorca = Array.isArray(data)
    ? data.find(r => r.id === 'ruta-pedra-sec-mallorca')
    : null;
  if (!rutaMallorca || !Array.isArray(rutaMallorca.pois)) return [];

  return rutaMallorca.pois.map(poi => {
    const imagenPOI = poi.image
      ? (poi.image.startsWith('http') ? poi.image : PEDRA_SEC_BASE + poi.image)
      : 'https://dynamoprojects.com/wp-content/uploads/2022/12/no-image.jpg';
    return {
      id: poi.id, nombre: poi.name, dificultad: '', km: 0, duracion: 0,
      tipo: '', descripcion: poi.narration || '', altitud: null,
      imagenes: [imagenPOI], videos: [], audio: null,
      puntos: poi.triggerArea?.center
        ? [[poi.triggerArea.center.lng, poi.triggerArea.center.lat]] : [],
      imagen: imagenPOI, esPedraEnSec: true
    };
  });
}

// Paginación
const rutasPorPagina = 6;
let paginaActual = 1;

const grid          = document.getElementById('rutas-grid');
const conteo        = document.getElementById('conteo-rutas');
const paginacion    = document.getElementById('paginacion');
const pagInfo       = document.getElementById('pag-info');
const valKm         = document.getElementById('val-km');
const valH          = document.getElementById('val-h');
const filDificultad = document.getElementById('fil-dificultad');
const filKm         = document.getElementById('fil-km');
const filH          = document.getElementById('fil-h');
const filTipo       = document.getElementById('fil-tipo');
const filSoloFavoritos = document.getElementById('fil-solo-favoritos');
const filPedraSec      = document.getElementById('fil-pedra-sec');
const btnReset         = document.getElementById('btn-reset');

filKm.addEventListener('input', () => {
  valKm.textContent = Number(filKm.value) < Number(filKm.max) ? filKm.value : '∞';
});
filH.addEventListener('input', () => {
  valH.textContent = Number(filH.value) < Number(filH.max) ? filH.value : '∞';
});

// Filtrado
function filtrarRutas() {
  const maxKm       = Number(filKm.value);
  const maxH        = Number(filH.value);
  const sinLimiteKm = maxKm >= Number(filKm.max);
  const sinLimiteH  = maxH >= Number(filH.max);
  const soloFavs    = filSoloFavoritos.checked;
  const soloPedra   = filPedraSec.checked;

  if (soloPedra) {
    return rutas.filter(r => r.esPedraEnSec && !(soloFavs && !GestorUsuarios.esFavorito(r.id)));
  }

  const hayFiltro = filDificultad.value || filTipo.value || !sinLimiteKm || !sinLimiteH;

  return rutas.filter(r => {
    if (soloFavs && !GestorUsuarios.esFavorito(r.id))  return false;
    if (r.esPedraEnSec && hayFiltro)                    return false;
    if (!r.esPedraEnSec) {
      if (filDificultad.value && r.dificultad !== filDificultad.value) return false;
      if (filTipo.value && r.tipo !== filTipo.value)                   return false;
      if (!sinLimiteKm && maxKm < r.km)                               return false;
      if (!sinLimiteH  && maxH  < r.duracion)                         return false;
    }
    return true;
  });
}

// Renderizado de tarjetas
async function renderizarRutas() {
  if (!rutasCargadas) return;
  const webpOk = await supportsWebP();

  const rutasFiltradas = filtrarRutas();
  const total = rutasFiltradas.length;
  conteo.textContent = total;

  const totalPaginas = Math.ceil(total / rutasPorPagina);
  if (paginaActual > totalPaginas) paginaActual = 1;
  const inicio = (paginaActual - 1) * rutasPorPagina;
  const rutasPagina = rutasFiltradas.slice(inicio, inicio + rutasPorPagina);

  grid.innerHTML = rutasPagina.map(ruta => {
    let desc = ruta.descripcion || '';
    let descCorta = desc;
    const punto = desc.indexOf('.');
    if (punto > 40 && punto < 120) descCorta = desc.slice(0, punto + 1);
    else if (desc.length > 120)    descCorta = desc.slice(0, 120).trim() + '…';

    const { thumb } = resolverUrls(ruta.imagen, webpOk);
    const fallback  = ruta.imagen;

    return `
    <div class="col-md-6 col-lg-4">
      <div class="mallorca-card ruta-card h-100 shadow-sm"
           data-idx="${rutas.indexOf(ruta)}"
           style="cursor:pointer;" tabindex="0" role="button"
           aria-label="Ver detalles de ${ruta.nombre}">
        <div class="mallorca-card-img-wrapper">
          <img src="${thumb}"
               data-fallback="${fallback}"
               class="mallorca-card-img"
               alt="Imagen de la ruta ${ruta.nombre}"
               loading="lazy" decoding="async"
               onerror="if(this.src!==this.dataset.fallback)this.src=this.dataset.fallback">
        </div>
        <div class="mallorca-card-body p-3">
          <h5 class="mallorca-card-title mb-2">${ruta.nombre}</h5>
          <button class="fav-btn always-visible" data-id="${ruta.id}"
                  aria-label="Añadir a favoritos"
                  style="position:absolute;top:10px;right:10px;background:none;border:none;font-size:1.4rem;z-index:2;display:block;">
            <i class="bi ${esFavoritoSeguro(ruta.id) ? 'bi-heart-fill' : 'bi-heart'}" style="color:#b85c00;"></i>
          </button>
          <div class="mallorca-card-details d-flex flex-wrap gap-2 mb-2">
            ${ruta.esPedraEnSec
              ? `<span class="badge pedra-sec-badge"><i class="bi bi-gem me-1"></i> Ruta Pedra en Sec</span>`
              : `
                <span class="mallorca-detail"><i class="bi bi-award-fill me-1" style="color:#b85c00;"></i>${ruta.dificultad}</span>
                <span class="mallorca-detail"><i class="bi bi-signpost-2-fill me-1" style="color:#a7d8e9;"></i>${ruta.km} km</span>
                <span class="mallorca-detail"><i class="bi bi-clock-fill me-1" style="color:#ffe066;"></i>${ruta.duracion} h</span>
                <span class="mallorca-detail"><i class="bi bi-arrow-repeat me-1" style="color:#b6d7b0;"></i>${ruta.tipo}</span>
                ${ruta.altitud ? `<span class="mallorca-detail"><i class="bi bi-graph-up-arrow me-1" style="color:#888;"></i>${ruta.altitud} m</span>` : ''}
              `}
          </div>
          <p class="mallorca-card-desc small text-muted mb-0">${descCorta}</p>
        </div>
      </div>
    </div>`;
  }).join('');

  pagInfo.textContent = totalPaginas > 1 ? `Página ${paginaActual} de ${totalPaginas}` : '';

  paginacion.innerHTML = '';
  if (totalPaginas > 1) {
    for (let i = 1; i <= totalPaginas; i++) {
      paginacion.innerHTML += `<button class="btn btn-sm ${i === paginaActual ? 'btn-primary' : 'btn-outline-primary'} mx-1" data-pag="${i}">${i}</button>`;
    }
  }

  document.querySelectorAll('.ruta-card').forEach(card => {
    card.addEventListener('click', () => mostrarModal(rutas[card.dataset.idx]));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });
  document.querySelectorAll('.fav-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const esFav = GestorUsuarios.toggleFavorito(btn.dataset.id);
      btn.querySelector('i').className = `bi ${esFav ? 'bi-heart-fill' : 'bi-heart'}`;
    });
  });
  paginacion.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      paginaActual = Number(btn.dataset.pag);
      renderizarRutas();
      document.getElementById('featured-destinations')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

// Galería

function construirItemsGaleria(ruta) {
  const items = [];
  (ruta.imagenes?.length ? ruta.imagenes : (ruta.imagen ? [ruta.imagen] : []))
    .forEach(img => items.push({ tipo: 'img', src: img, thumb: img, name: '' }));

  (ruta.videos || []).forEach(vid => {
    const url = vid.contentUrl || (typeof vid === 'string' ? vid : null);
    if (!url) return;
    if (esUrlYoutube(url)) {
      items.push({ tipo: 'youtube', src: url, thumb: vid.thumbnailUrl || youtubeThumbnail(url), name: vid.name || 'Vídeo' });
    } else {
      items.push({ tipo: 'video', src: url, thumb: vid.thumbnailUrl || '', name: vid.name || 'Vídeo' });
    }
  });
  return items;
}

let _galeriaIdxActual = 0;

async function renderItemGaleria(galeria, galeriaThumbs, galeriaItems, idx, webpOk) {
  _galeriaIdxActual = idx;
  const item = galeriaItems[idx];

  let contenidoHtml = '';

  if (item.tipo === 'img') {
    const { full } = resolverUrls(item.src, webpOk);
    contenidoHtml = `
      <img src="${full}"
           data-fallback="${item.src}"
           alt="${item.name || 'Imagen de la ruta'}"
           style="max-width:100%;max-height:350px;object-fit:contain;display:block;margin:auto;cursor:zoom-in;"
           loading="lazy" decoding="async"
           onerror="if(this.src!==this.dataset.fallback)this.src=this.dataset.fallback"
           data-fullscreen="true">`;

  } else if (item.tipo === 'video') {
    if (item.thumb) {
      contenidoHtml = `
        <div class="galeria-video-thumb" data-src="${item.src}" data-tipo="video"
             style="position:relative;cursor:pointer;max-width:100%;max-height:350px;display:flex;align-items:center;justify-content:center;margin:auto;background:#000;border-radius:8px;overflow:hidden;">
          <img src="${item.thumb}" alt="${item.name}" style="max-width:100%;max-height:350px;object-fit:contain;display:block;opacity:0.85;">
          <div class="galeria-play-overlay" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,0,0,.6);border-radius:50%;width:64px;height:64px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
            <i class="bi bi-play-fill" style="color:#fff;font-size:2rem;margin-left:4px;"></i>
          </div>
          <span style="position:absolute;bottom:8px;left:10px;color:#fff;font-size:.75rem;background:rgba(0,0,0,.5);padding:2px 7px;border-radius:4px;pointer-events:none;">
            <i class="bi bi-camera-video-fill me-1"></i>${item.name}
          </span>
        </div>`;
    } else {
      contenidoHtml = `<video controls style="max-width:100%;max-height:350px;display:block;margin:auto;" preload="none"><source src="${item.src}">Tu navegador no soporta vídeo HTML5.</video>`;
    }

  } else if (item.tipo === 'youtube') {
    contenidoHtml = `
      <div class="galeria-video-thumb" data-src="${youtubeEmbedUrl(item.src)}" data-tipo="youtube"
           style="position:relative;cursor:pointer;max-width:100%;max-height:350px;display:flex;align-items:center;justify-content:center;margin:auto;background:#000;border-radius:8px;overflow:hidden;">
        ${item.thumb
          ? `<img src="${item.thumb}" alt="${item.name}" style="max-width:100%;max-height:350px;object-fit:contain;display:block;opacity:0.85;">`
          : `<div style="width:480px;height:270px;background:#111;"></div>`}
        <div class="galeria-play-overlay" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(220,0,0,.85);border-radius:50%;width:64px;height:64px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
          <i class="bi bi-play-fill" style="color:#fff;font-size:2rem;margin-left:4px;"></i>
        </div>
        <span style="position:absolute;bottom:8px;left:10px;color:#fff;font-size:.75rem;background:rgba(0,0,0,.5);padding:2px 7px;border-radius:4px;pointer-events:none;">
          <i class="bi bi-youtube me-1" style="color:#f00;"></i>${item.name}
        </span>
      </div>`;
  }

  const btnFullscreen = item.tipo === 'img'
    ? `<button id="btn-fullscreen" title="Ver en pantalla completa"
         style="position:absolute;top:8px;left:8px;background:rgba(0,0,0,.55);border:none;border-radius:6px;
                color:#fff;font-size:1.1rem;padding:4px 8px;cursor:pointer;z-index:2;" aria-label="Ver imagen en pantalla completa">
         <i class="bi bi-fullscreen"></i>
       </button>` : '';

  galeria.innerHTML = contenidoHtml + `
    ${btnFullscreen}
    <div class="galeria-nav">
      <button class="galeria-btn" id="galeria-prev" aria-label="Imagen anterior"><i class="bi bi-chevron-left"></i></button>
      <button class="galeria-btn" id="galeria-next" aria-label="Imagen siguiente"><i class="bi bi-chevron-right"></i></button>
    </div>`;

  if (galeriaThumbs) {
    galeriaThumbs.innerHTML = galeriaItems.map((it, i) => {
      let thumbSrc = it.thumb || it.src;
      if (it.tipo === 'img') {
        const { thumb } = resolverUrls(it.src, webpOk);
        thumbSrc = thumb;
      }
      const isVideo   = it.tipo !== 'img';
      const isActive  = i === idx;
      const playIcon  = isVideo ? `<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#fff;font-size:.8rem;pointer-events:none;">▶</span>` : '';
      return `
        <button class="galeria-thumb-btn${isActive ? ' active' : ''}" data-dot="${i}"
                aria-label="${isVideo ? '▶ ' : ''}${it.name || 'Imagen ' + (i + 1)}"
                style="border:2px solid ${isActive ? '#b85c00' : 'transparent'};border-radius:6px;padding:0;
                       background:none;cursor:pointer;position:relative;flex-shrink:0;overflow:hidden;
                       width:64px;height:48px;">
          <img src="${thumbSrc}" data-fallback="${it.src}"
               alt="" loading="lazy" decoding="async"
               style="width:64px;height:48px;object-fit:cover;display:block;"
               onerror="if(this.src!==this.dataset.fallback)this.src=this.dataset.fallback">
          ${playIcon}
        </button>`;
    }).join('');
  }

  galeria.querySelector('.galeria-video-thumb')?.addEventListener('click', e => {
    e.stopPropagation();
    const el = e.currentTarget;
    const tipo = el.dataset.tipo;
    const src  = el.dataset.src;
    if (tipo === 'youtube') {
      el.innerHTML = `<iframe src="${src}" allow="autoplay;encrypted-media" allowfullscreen
        style="width:100%;height:350px;border:none;border-radius:8px;display:block;"></iframe>`;
    } else {
      el.innerHTML = `<video controls autoplay style="max-width:100%;max-height:350px;display:block;margin:auto;">
        <source src="${src}">Tu navegador no soporta vídeo HTML5.</video>`;
    }
  });

  document.getElementById('btn-fullscreen')?.addEventListener('click', e => {
    e.stopPropagation();
    abrirFullscreen(galeriaItems, _galeriaIdxActual, webpOk);
  });

  galeria.querySelector('img[data-fullscreen]')?.addEventListener('click', () => {
    abrirFullscreen(galeriaItems, _galeriaIdxActual, webpOk);
  });

  const navPrev = () => {
    const ni = (_galeriaIdxActual - 1 + galeriaItems.length) % galeriaItems.length;
    renderItemGaleria(galeria, galeriaThumbs, galeriaItems, ni, webpOk);
  };
  const navNext = () => {
    const ni = (_galeriaIdxActual + 1) % galeriaItems.length;
    renderItemGaleria(galeria, galeriaThumbs, galeriaItems, ni, webpOk);
  };

  document.getElementById('galeria-prev').onclick = e => { e.stopPropagation(); navPrev(); };
  document.getElementById('galeria-next').onclick = e => { e.stopPropagation(); navNext(); };

  galeriaThumbs?.querySelectorAll('.galeria-thumb-btn').forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      renderItemGaleria(galeria, galeriaThumbs, galeriaItems, Number(btn.dataset.dot), webpOk);
    };
  });
}

// Visor en pantalla completa
function abrirFullscreen(galeriaItems, idxInicial, webpOk) {
  document.getElementById('fs-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'fs-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Vista en pantalla completa');
  overlay.tabIndex = -1;
  overlay.style.cssText = `
    position:fixed;top:0;left:0;width:100vw;height:100vh;
    background:rgba(0,0,0,.95);display:flex;flex-direction:column;
    align-items:center;justify-content:center;z-index:10001;
    outline:none;`;

  let idx = idxInicial;

  const renderFs = () => {
    const item = galeriaItems[idx];
    const counter = `${idx + 1} / ${galeriaItems.length}`;

    let mediaHtml = '';
    if (item.tipo === 'img') {
      const { full } = resolverUrls(item.src, webpOk);
      mediaHtml = `<img src="${full}" data-fallback="${item.src}"
                    alt="${item.name || 'Imagen'}"
                    style="max-width:95vw;max-height:88vh;object-fit:contain;border-radius:6px;display:block;"
                    onerror="if(this.src!==this.dataset.fallback)this.src=this.dataset.fallback">`;
    } else if (item.tipo === 'video') {
      mediaHtml = `<video controls autoplay style="max-width:95vw;max-height:88vh;display:block;border-radius:6px;">
                     <source src="${item.src}">Tu navegador no soporta vídeo HTML5.</video>`;
    } else if (item.tipo === 'youtube') {
      const embedUrl = youtubeEmbedUrl(item.src);
      mediaHtml = `<iframe src="${embedUrl}" allow="autoplay;encrypted-media" allowfullscreen
                    style="width:80vw;height:80vh;border:none;border-radius:6px;display:block;"></iframe>`;
    }

    overlay.innerHTML = `
      <button id="fs-close" aria-label="Cerrar pantalla completa"
              style="position:absolute;top:16px;right:20px;background:none;border:none;
                     color:#fff;font-size:2rem;cursor:pointer;z-index:2;">&times;</button>
      <span style="position:absolute;top:20px;left:50%;transform:translateX(-50%);
                   color:rgba(255,255,255,.6);font-size:.85rem;">${counter}</span>
      <div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;">
        ${mediaHtml}
      </div>
      <div style="position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:center;gap:12px;padding:12px;background:rgba(0,0,0,.4);overflow-x:auto;">
        ${galeriaItems.map((it, i) => {
          let thumbSrc;
          if (it.tipo === 'img') {
            const { thumb } = resolverUrls(it.src, webpOk);
            thumbSrc = thumb;
          } else if (it.tipo === 'youtube') {
            thumbSrc = it.thumb || youtubeThumbnail(it.src) || '';
          } else { // video
            thumbSrc = it.thumb || '';
          }
          const isVid = it.tipo !== 'img';
          const playIcon = isVid
            ? `<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#fff;font-size:.75rem;background:rgba(0,0,0,.5);border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;">▶</span>`
            : '';
          return `
            <button data-fsi="${i}" aria-label="${isVid ? '▶ ' : ''}${it.name || 'Item ' + (i+1)}"
                    style="border:2px solid ${i===idx?'#b85c00':'rgba(255,255,255,.25)'};
                           border-radius:5px;padding:0;background:none;cursor:pointer;
                           flex-shrink:0;overflow:hidden;position:relative;width:60px;height:44px;">
              <img src="${thumbSrc}" data-fallback="${it.src || ''}"
                   alt="" loading="lazy" decoding="async"
                   style="width:60px;height:44px;object-fit:cover;display:block;"
                   onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
              ${playIcon}
              <div style="display:none;width:60px;height:44px;background:#333;align-items:center;justify-content:center;color:#fff;font-size:1.5rem;">🎬</div>
            </button>`;
        }).join('')}
      </div>
      <button id="fs-prev" aria-label="Anterior"
              style="position:absolute;left:12px;top:50%;transform:translateY(-50%);
                     background:rgba(0,0,0,.5);border:none;color:#fff;font-size:2rem;
                     border-radius:50%;width:48px;height:48px;cursor:pointer;display:flex;align-items:center;justify-content:center;">
        <i class="bi bi-chevron-left"></i>
      </button>
      <button id="fs-next" aria-label="Siguiente"
              style="position:absolute;right:12px;top:50%;transform:translateY(-50%);
                     background:rgba(0,0,0,.5);border:none;color:#fff;font-size:2rem;
                     border-radius:50%;width:48px;height:48px;cursor:pointer;display:flex;align-items:center;justify-content:center;">
        <i class="bi bi-chevron-right"></i>
      </button>`;

    overlay.querySelector('#fs-close').onclick = () => {
      overlay.remove();
      document.getElementById('modal-ruta')?.focus();
    };
    overlay.querySelectorAll('[data-fsi]').forEach(btn => {
      btn.onclick = () => { idx = Number(btn.dataset.fsi); renderFs(); };
    });
    overlay.querySelector('#fs-prev').onclick = e => {
      e.stopPropagation(); idx = (idx - 1 + galeriaItems.length) % galeriaItems.length; renderFs();
    };
    overlay.querySelector('#fs-next').onclick = e => {
      e.stopPropagation(); idx = (idx + 1) % galeriaItems.length; renderFs();
    };
  };

  overlay.addEventListener('keydown', e => {
    if (e.key === 'Escape')       { overlay.remove(); document.getElementById('modal-ruta')?.focus(); }
    if (e.key === 'ArrowLeft')    { idx = (idx - 1 + galeriaItems.length) % galeriaItems.length; renderFs(); }
    if (e.key === 'ArrowRight')   { idx = (idx + 1) % galeriaItems.length; renderFs(); }
  });

  overlay.addEventListener('click', e => {
    if (e.target === overlay) { overlay.remove(); document.getElementById('modal-ruta')?.focus(); }
  });

  renderFs();
  document.body.appendChild(overlay);
  overlay.focus();
}

// Modal de detalle de ruta

function getFocusables(container) {
  return Array.from(container.querySelectorAll(
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )).filter(el => !el.closest('[aria-hidden="true"]') && el.offsetParent !== null);
}

function trapFocus(container, e) {
  if (e.key !== 'Tab') return;
  const focusables = getFocusables(container);
  if (!focusables.length) { e.preventDefault(); return; }
  const first = focusables[0], last = focusables[focusables.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first) { e.preventDefault(); last.focus(); }
  } else {
    if (document.activeElement === last)  { e.preventDefault(); first.focus(); }
  }
}

async function mostrarModal(ruta) {
  const webpOk = await supportsWebP();

  let modal = document.getElementById('modal-ruta');
  let esNuevo = !modal;

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-ruta';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'modal-titulo');
    modal.tabIndex = -1;
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:9999;';
    modal.innerHTML = `
      <div class="modal-box" role="document">
        <button id="cerrar-modal" aria-label="Cerrar"
                style="position:absolute;top:10px;right:10px;font-size:1.5em;background:none;border:none;cursor:pointer;">&times;</button>

        <div class="galeria-ruta" id="galeria-ruta" style="position:relative;"></div>

        <!-- Thumbnails de navegación de galería -->
        <div id="galeria-thumbs"
             style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:8px 0 4px;overflow-x:auto;padding:2px 0;">
        </div>

        <div class="modal-fav-container" style="text-align:right;margin-bottom:.5em;">
          <button id="modal-fav-btn" class="fav-btn" aria-label="Añadir a favoritos"
                  style="background:none;border:none;font-size:1.8rem;cursor:pointer;">
            <i class="bi bi-heart" style="color:#b85c00;"></i>
          </button>
        </div>

        <h4 id="modal-titulo" style="margin-bottom:.5em;"></h4>
        <div class="detalles-ruta" id="detalles-ruta"></div>

        <div id="audio-btns" style="display:flex;gap:.5em;flex-wrap:wrap;margin-bottom:.5em;">
          <button class="escuchar-btn" id="escuchar-btn" aria-label="Escuchar descripción con voz sintética">
            <i class="bi bi-volume-up-fill"></i> Escuchar descripción
          </button>
        </div>

        <p id="modal-desc" style="margin-bottom:.7em;"></p>
        <div class="mapa-ruta" id="mapa-ruta" aria-label="Mapa de la ruta" tabindex="-1"></div>
        <div class="tiempo-ruta" id="tiempo-ruta"><span>Cargando el tiempo…</span></div>
        <div style="display:flex;justify-content:center;margin-top:1.2em;">
          <button id="cerrar-modal-abajo"
                  style="background:#5a7a47;color:#fff;border:none;border-radius:1.5em;padding:.6em 2.2em;font-size:1.1em;font-weight:500;cursor:pointer;"
                  aria-label="Cerrar">Cerrar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  const focusAnterior = document.activeElement;

  function cerrarModal() {
    modal.style.display = 'none';
    modal.removeEventListener('keydown', onKeyModal);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    pararAudioNarrador();
    if (focusAnterior && typeof focusAnterior.focus === 'function') {
      focusAnterior.focus();
    }
  }

  function onKeyModal(e) {
    if (e.key === 'Escape') { cerrarModal(); return; }
    trapFocus(modal.querySelector('.modal-box'), e);
  }

  modal.addEventListener('keydown', onKeyModal);
  modal.addEventListener('click', e => { if (e.target === modal) cerrarModal(); });

  document.getElementById('cerrar-modal').onclick      = cerrarModal;
  document.getElementById('cerrar-modal-abajo').onclick = cerrarModal;

  const galeria      = document.getElementById('galeria-ruta');
  const galeriaThumbs = document.getElementById('galeria-thumbs');
  const galeriaItems = construirItemsGaleria(ruta);
  _galeriaIdxActual = 0;

  if (galeriaItems.length === 0) {
    galeria.innerHTML = '<div class="text-center p-3">Sin imágenes ni vídeos</div>';
    galeriaThumbs.innerHTML = '';
  } else {
    await renderItemGaleria(galeria, galeriaThumbs, galeriaItems, 0, webpOk);
  }

  // Navegación de la galería con las flechas del teclado.
  const modalBox = modal.querySelector('.modal-box');
  modalBox.addEventListener('keydown', e => {
    // Se ignora cuando el foco está en un botón de la galería.
    const tag = document.activeElement?.tagName;
    if (tag === 'BUTTON' && document.activeElement.id !== 'modal-ruta') return;
    if (e.key === 'ArrowLeft') {
      const ni = (_galeriaIdxActual - 1 + galeriaItems.length) % galeriaItems.length;
      renderItemGaleria(galeria, galeriaThumbs, galeriaItems, ni, webpOk);
    } else if (e.key === 'ArrowRight') {
      const ni = (_galeriaIdxActual + 1) % galeriaItems.length;
      renderItemGaleria(galeria, galeriaThumbs, galeriaItems, ni, webpOk);
    }
  });

  document.getElementById('modal-titulo').textContent = ruta.nombre;

  const modalFavBtn = document.getElementById('modal-fav-btn');
  const iconoFav    = modalFavBtn.querySelector('i');
  const actualizarIconoFav = () => {
    const esFav = GestorUsuarios.esFavorito(ruta.id);
    iconoFav.className = `bi ${esFav ? 'bi-heart-fill' : 'bi-heart'}`;
    modalFavBtn.setAttribute('aria-label', esFav ? 'Quitar de favoritos' : 'Añadir a favoritos');
  };
  actualizarIconoFav();
  modalFavBtn.onclick = e => {
    e.stopPropagation();
    GestorUsuarios.toggleFavorito(ruta.id);
    actualizarIconoFav();
    if (typeof renderizarRutas === 'function') renderizarRutas();
  };

  const badge = (icon, txt, cls) =>
    `<span class="detalle-badge ${cls}"><i class="bi ${icon}"></i> ${txt}</span>`;
  document.getElementById('detalles-ruta').innerHTML =
    badge('bi-award-fill',      ruta.dificultad, 'dificultad-' + (ruta.dificultad || '').toLowerCase()) +
    badge('bi-signpost-2-fill', ruta.km + ' km', '') +
    badge('bi-clock-fill',      ruta.duracion + ' h', '') +
    badge('bi-arrow-repeat',    ruta.tipo, 'tipo-' + (ruta.tipo || '').toLowerCase()) +
    (ruta.altitud ? badge('bi-graph-up-arrow', ruta.altitud + ' m', '') : '');

  // Audio
  const audioBtns = document.getElementById('audio-btns');
  document.getElementById('btn-narrador-humano')?.remove();

  const escucharBtn = document.getElementById('escuchar-btn');
  const synth = window.speechSynthesis;
  let utter = null, escuchando = false;

  escucharBtn.innerHTML = '<i class="bi bi-volume-up-fill"></i> Escuchar descripción';
  escucharBtn.classList.remove('paused');

  // Clonar para eliminar listeners previos
  const nuevoEscuchar = escucharBtn.cloneNode(true);
  escucharBtn.replaceWith(nuevoEscuchar);
  const escucharBtnFinal = document.getElementById('escuchar-btn');

  escucharBtnFinal.onclick = () => {
    if (!synth) return;
    if (!escuchando) {
      if (utter) synth.cancel();
      utter = new SpeechSynthesisUtterance(ruta.descripcion);
      utter.lang = 'es-ES'; utter.rate = 1;
      utter.onend = () => {
        escuchando = false;
        escucharBtnFinal.classList.remove('paused');
        escucharBtnFinal.innerHTML = '<i class="bi bi-volume-up-fill"></i> Escuchar descripción';
      };
      synth.speak(utter);
      escuchando = true;
      escucharBtnFinal.innerHTML = '<i class="bi bi-pause-fill"></i> Pausar';
    } else {
      if (synth.speaking && !synth.paused) {
        synth.pause();
        escucharBtnFinal.classList.add('paused');
        escucharBtnFinal.innerHTML = '<i class="bi bi-play-fill"></i> Reanudar';
      } else if (synth.paused) {
        synth.resume();
        escucharBtnFinal.classList.remove('paused');
        escucharBtnFinal.innerHTML = '<i class="bi bi-pause-fill"></i> Pausar';
      }
    }
  };

  let audioNarrador = null;
  function pararAudioNarrador() {
    if (audioNarrador) { audioNarrador.pause(); audioNarrador.currentTime = 0; audioNarrador = null; }
    const btn = document.getElementById('btn-narrador-humano');
    if (btn) { btn.innerHTML = '<i class="bi bi-mic-fill"></i> Escuchar descripción (narrador humano)'; btn.classList.remove('paused'); }
  }

  if (ruta.audio?.contentUrl) {
    const btnNarrador = document.createElement('button');
    btnNarrador.id = 'btn-narrador-humano';
    btnNarrador.className = 'escuchar-btn';
    btnNarrador.setAttribute('aria-label', 'Escuchar narrador humano');
    btnNarrador.innerHTML = '<i class="bi bi-mic-fill"></i> Escuchar descripción (narrador humano)';
    btnNarrador.style.background = '#3a5d3a';
    audioBtns.appendChild(btnNarrador);

    btnNarrador.onclick = () => {
      if (synth?.speaking) {
        synth.cancel(); escuchando = false;
        escucharBtnFinal.classList.remove('paused');
        escucharBtnFinal.innerHTML = '<i class="bi bi-volume-up-fill"></i> Escuchar descripción';
      }
      if (!audioNarrador) {
        audioNarrador = new Audio(ruta.audio.contentUrl);
        audioNarrador.onended = () => pararAudioNarrador();
        audioNarrador.onerror = () => {
          pararAudioNarrador();
          mostrarToast('No se pudo cargar el audio del narrador.', 'warning');
        };
        audioNarrador.play();
        btnNarrador.innerHTML = '<i class="bi bi-pause-fill"></i> Pausar narrador';
      } else if (!audioNarrador.paused) {
        audioNarrador.pause();
        btnNarrador.innerHTML = '<i class="bi bi-play-fill"></i> Reanudar narrador';
        btnNarrador.classList.add('paused');
      } else {
        audioNarrador.play();
        btnNarrador.innerHTML = '<i class="bi bi-pause-fill"></i> Pausar narrador';
        btnNarrador.classList.remove('paused');
      }
    };
  }

  document.getElementById('modal-desc').textContent = ruta.descripcion;

  // El mapa no debe recibir foco con Tab (tabindex=-1 ya está en el HTML).
  setTimeout(() => {
    const mapaDiv = document.getElementById('mapa-ruta');
    if (!mapaDiv || !window.L) return;
    if (mapaDiv._leaflet_map) { mapaDiv._leaflet_map.remove(); mapaDiv._leaflet_map = null; }

    let center = [39.65, 2.9];
    if (ruta.puntos?.length) center = [ruta.puntos[0][1], ruta.puntos[0][0]];

    const map = L.map(mapaDiv, { scrollWheelZoom: true, dragging: true, tap: false,
      keyboard: false  // desactivar navegación por teclado del mapa (no confundir con la del modal)
    }).setView(center, 12);
    mapaDiv._leaflet_map = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    if (ruta.puntos?.length > 1) {
      const lls = ruta.puntos.map(pt => [pt[1], pt[0]]);
      L.polyline(lls, { color: '#5a7a47', weight: 5 }).addTo(map);
      map.fitBounds(lls, { padding: [20, 20] });
    } else if (ruta.puntos?.length === 1) {
      L.marker([ruta.puntos[0][1], ruta.puntos[0][0]]).addTo(map);
    }
  }, 100);

  // Tiempo
  const tiempoDiv = document.getElementById('tiempo-ruta');
  tiempoDiv.innerHTML = '<span aria-live="polite">Cargando el tiempo…</span>';
  let coords = [39.65, 2.9];
  if (ruta.puntos?.length) coords = [ruta.puntos[0][1], ruta.puntos[0][0]];

  const iconosTiempo = {
    0:'☀️',1:'🌤️',2:'⛅',3:'☁️',45:'🌫️',48:'🌫️',
    51:'🌦️',53:'🌦️',55:'🌦️',61:'🌧️',63:'🌧️',65:'🌧️',
    80:'🌦️',81:'🌦️',82:'🌦️',95:'⛈️',96:'⛈️',99:'⛈️'
  };

  fetch(`https://api.open-meteo.com/v1/forecast?latitude=${coords[0]}&longitude=${coords[1]}&current_weather=true&timezone=auto`)
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(data => {
      if (data.current_weather) {
        const w = data.current_weather;
        tiempoDiv.innerHTML = `
          <span class="tiempo-icono" aria-hidden="true">${iconosTiempo[w.weathercode] || '❓'}</span>
          <span><strong>${w.temperature}°C</strong> · viento ${w.windspeed} km/h</span>`;
      } else {
        throw new Error('Sin datos de tiempo');
      }
    })
    .catch(err => {
      console.warn('Error API del tiempo:', err.message);
      tiempoDiv.innerHTML = `
        <span class="tiempo-icono" aria-hidden="true">⚠️</span>
        <span style="color:#856404;">No se pudo cargar el tiempo.
          <button onclick="this.closest('.tiempo-ruta').dispatchEvent(new Event('retry-weather'))"
                  style="background:none;border:none;color:#b85c00;text-decoration:underline;cursor:pointer;padding:0;">
            Reintentar
          </button>
        </span>`;
      tiempoDiv.addEventListener('retry-weather', () => {
        tiempoDiv.innerHTML = '<span>Cargando el tiempo…</span>';
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${coords[0]}&longitude=${coords[1]}&current_weather=true&timezone=auto`)
          .then(r => r.json())
          .then(data => {
            const w = data.current_weather;
            tiempoDiv.innerHTML = `<span class="tiempo-icono">${iconosTiempo[w.weathercode]||'❓'}</span><span><strong>${w.temperature}°C</strong> · ${w.windspeed} km/h</span>`;
          })
          .catch(() => { tiempoDiv.innerHTML = '<span>El tiempo no está disponible en este momento.</span>'; });
      }, { once: true });
    });

  modal.style.display = 'flex';

  requestAnimationFrame(() => {
    const focusables = getFocusables(modal.querySelector('.modal-box'));
    if (focusables.length) focusables[0].focus();
    else modal.focus();
  });
}

// Mensajes de error no bloqueantes
function mostrarToast(mensaje, tipo = 'info') {
  const colores = { info: '#0d6efd', warning: '#ffc107', danger: '#dc3545', success: '#198754' };
  const toast = document.createElement('div');
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');
  toast.style.cssText = `
    position:fixed;bottom:24px;right:24px;z-index:10100;
    background:${colores[tipo] || colores.info};color:#fff;
    padding:.75em 1.2em;border-radius:8px;font-size:.95rem;
    box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:320px;
    animation:fadeInUp .3s ease;`;
  toast.textContent = mensaje;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}

// Eventos de filtros
[filDificultad, filKm, filH, filTipo].forEach(fil => {
  fil.addEventListener('change', () => { paginaActual = 1; renderizarRutas(); });
});

btnReset.addEventListener('click', e => {
  e.preventDefault();
  filDificultad.value = '';
  filKm.value = filKm.max; filH.value = filH.max; filTipo.value = '';
  valKm.textContent = '∞'; valH.textContent = '∞';
  paginaActual = 1; renderizarRutas();
});

filSoloFavoritos.addEventListener('change', () => {
  if (filSoloFavoritos.checked) {
    filDificultad.value = ''; filKm.value = filKm.max; filH.value = filH.max; filTipo.value = '';
    valKm.textContent = '∞'; valH.textContent = '∞';
  }
  paginaActual = 1; renderizarRutas();
});

filPedraSec.addEventListener('change', () => {
  const dis = filPedraSec.checked;
  [filDificultad, filKm, filH, filTipo].forEach(f => f.disabled = dis);
  if (dis) {
    filDificultad.value = ''; filKm.value = filKm.max; filH.value = filH.max; filTipo.value = '';
    valKm.textContent = '∞'; valH.textContent = '∞';
  }
  paginaActual = 1; renderizarRutas();
});

// Inicialización
function iniciarCargaRutas() {
  if (window.GestorUsuarios) {
    cargarRutas();
  } else {
    const check = setInterval(() => {
      if (window.GestorUsuarios) { clearInterval(check); cargarRutas(); }
    }, 50);
  }
}
iniciarCargaRutas();