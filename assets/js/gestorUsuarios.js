// Autenticación con Google y sincronización de datos con Firestore.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";

const GestorUsuarios = (function () {
  // Almacenamiento local
  const LS_FAV  = 'favoritos';
  const LS_QUIZ = 'quizResultados';

  function getFavLocal()  { try { return JSON.parse(localStorage.getItem(LS_FAV))  || []; } catch { return []; } }
  function setFavLocal(a) { localStorage.setItem(LS_FAV,  JSON.stringify(a)); }
  function getQuizLocal() { try { return JSON.parse(localStorage.getItem(LS_QUIZ)) || []; } catch { return []; } }
  function setQuizLocal(a){ localStorage.setItem(LS_QUIZ, JSON.stringify(a)); }

  // Estado
  let auth           = null;
  let db             = null;
  let usuarioActual  = null;
  let inicializado   = false;

  // Menú de perfil
  function _crearDropdown() {
    if (document.getElementById('perfil-dropdown')) return;

    const dd = document.createElement('div');
    dd.id = 'perfil-dropdown';
    dd.setAttribute('role', 'menu');
    dd.setAttribute('aria-label', 'Menú de usuario');
    dd.style.cssText = `
      display:none;position:fixed;top:64px;right:16px;min-width:220px;
      background:#fff;border-radius:10px;box-shadow:0 4px 20px rgba(0,0,0,.18);
      z-index:99999;padding:.5em 0;font-family:inherit;
    `;
    dd.innerHTML = `
      <div id="dd-user-info" style="padding:.7em 1.1em .5em;border-bottom:1px solid #eee;">
        <div id="dd-nombre" style="font-weight:600;font-size:.97rem;color:#222;"></div>
        <div id="dd-email"  style="font-size:.82rem;color:#666;"></div>
      </div>
      <button id="dd-historial" role="menuitem"
        style="width:100%;text-align:left;background:none;border:none;padding:.65em 1.1em;
               font-size:.95rem;cursor:pointer;color:#2d4c2a;display:flex;align-items:center;gap:.5em;">
        <i class="bi bi-trophy"></i> Ver mis resultados del Quiz
      </button>
      <button id="dd-cerrar-sesion" role="menuitem"
        style="width:100%;text-align:left;background:none;border:none;padding:.65em 1.1em;
               font-size:.95rem;cursor:pointer;color:#b85c00;display:flex;align-items:center;gap:.5em;">
        <i class="bi bi-box-arrow-right"></i> Cerrar sesión
      </button>
    `;
    document.body.appendChild(dd);

    document.addEventListener('click', e => {
      if (!dd.contains(e.target) && e.target.id !== 'btn-google-login') {
        dd.style.display = 'none';
      }
    });

    document.getElementById('dd-cerrar-sesion').onclick = () => {
      dd.style.display = 'none';
      api.cerrarSesion();
    };

    document.getElementById('dd-historial').onclick = () => {
      dd.style.display = 'none';
      _mostrarHistorialQuiz();
    };
  }

  function _actualizarBotonSesion(user) {
    const btn = document.getElementById('btn-google-login');
    if (!btn) return;

    if (user) {
      const nombre = user.displayName || user.email || 'Usuario';
      const nombreCorto = nombre.split(' ')[0];
      btn.textContent = `👤 ${nombreCorto}`;
      btn.setAttribute('aria-label', 'Abrir menú de usuario');
      btn.setAttribute('aria-haspopup', 'true');
      btn.setAttribute('aria-expanded', 'false');

      _crearDropdown();
      document.getElementById('dd-nombre').textContent = nombre;
      document.getElementById('dd-email').textContent  = user.email || '';

      btn.onclick = e => {
        e.preventDefault();
        const dd = document.getElementById('perfil-dropdown');
        const abierto = dd.style.display === 'block';
        dd.style.display = abierto ? 'none' : 'block';
        btn.setAttribute('aria-expanded', String(!abierto));
      };
    } else {
      btn.textContent = 'Iniciar sesión';
      btn.setAttribute('aria-label', 'Iniciar sesión con Google');
      btn.removeAttribute('aria-haspopup');
      btn.removeAttribute('aria-expanded');
      btn.onclick = e => {
        e.preventDefault();
        api.iniciarSesionGoogle();
      };
    }
  }

  // Historial del quiz
  function _mostrarHistorialQuiz() {
    let modal = document.getElementById('modal-historial-quiz');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-historial-quiz';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Historial de resultados del Quiz');
      modal.setAttribute('tabindex', '-1');
      modal.style.cssText = `
        position:fixed;top:0;left:0;width:100vw;height:100vh;
        background:rgba(0,0,0,0.55);display:flex;align-items:center;
        justify-content:center;z-index:99998;
      `;
      document.body.appendChild(modal);
      modal.addEventListener('click', e => { if (e.target === modal) modal.style.display = 'none'; });
      modal.addEventListener('keydown', e => { if (e.key === 'Escape') modal.style.display = 'none'; });
    }

    const resultados = getQuizLocal();

    let filas = '';
    if (resultados.length === 0) {
      filas = `<tr><td colspan="3" style="text-align:center;padding:1.2em;color:#888;">
                Aún no has completado ningún quiz.
               </td></tr>`;
    } else {
      const ordenados = [...resultados].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
      filas = ordenados.map((r, i) => {
        const fecha  = new Date(r.fecha);
        const fechaStr = fecha.toLocaleDateString('es-ES', { day:'2-digit', month:'short', year:'numeric' });
        const horaStr  = fecha.toLocaleTimeString('es-ES', { hour:'2-digit', minute:'2-digit' });
        const pct   = Math.round((r.aciertos / r.total) * 100);
        const color = pct >= 80 ? '#2d6a2d' : pct >= 50 ? '#8a6500' : '#b85c00';
        const medalla = pct >= 80 ? '🥇' : pct >= 50 ? '🥈' : '🥉';
        return `
          <tr style="border-bottom:1px solid #f0f0f0;">
            <td style="padding:.6em .8em;color:#555;">${fechaStr}<br><small style="color:#aaa;">${horaStr}</small></td>
            <td style="padding:.6em .8em;text-align:center;font-size:1.35rem;">${medalla}</td>
            <td style="padding:.6em .8em;text-align:center;font-weight:700;color:${color};">
              ${r.aciertos}/${r.total} <small style="font-weight:400;color:#aaa;">(${pct}%)</small>
            </td>
          </tr>`;
      }).join('');
    }

    const mejor = resultados.length
      ? Math.max(...resultados.map(r => Math.round((r.aciertos / r.total) * 100)))
      : null;
    const resumenMejor = mejor !== null
      ? `<div style="text-align:center;margin-bottom:1em;font-size:.93rem;color:#5a7a47;">
           🏆 Tu mejor resultado: <strong>${mejor}%</strong> &nbsp;|&nbsp; ${resultados.length} partida${resultados.length !== 1 ? 's' : ''} jugada${resultados.length !== 1 ? 's' : ''}
         </div>`
      : '';

    modal.innerHTML = `
      <div style="background:#fff;border-radius:14px;max-width:440px;width:92vw;
                  max-height:80vh;display:flex;flex-direction:column;
                  box-shadow:0 8px 32px rgba(0,0,0,.18);overflow:hidden;">
        <div style="padding:1.2em 1.4em .8em;border-bottom:1px solid #eee;
                    display:flex;align-items:center;justify-content:space-between;">
          <h3 style="margin:0;font-size:1.1rem;color:#2d4c2a;">
            <i class="bi bi-trophy-fill" style="color:#e6a817;margin-right:.4em;"></i>
            Mis resultados del Quiz
          </h3>
          <button aria-label="Cerrar historial"
            style="background:none;border:none;font-size:1.4rem;cursor:pointer;color:#888;line-height:1;"
            onclick="document.getElementById('modal-historial-quiz').style.display='none'">&times;</button>
        </div>
        <div style="overflow-y:auto;flex:1;padding:1em 1.2em;">
          ${resumenMejor}
          <table style="width:100%;border-collapse:collapse;font-size:.9rem;">
            <thead>
              <tr style="background:#f5f9f4;">
                <th style="padding:.5em .8em;text-align:left;color:#5a7a47;font-weight:600;">Fecha</th>
                <th style="padding:.5em .8em;text-align:center;color:#5a7a47;font-weight:600;"></th>
                <th style="padding:.5em .8em;text-align:center;color:#5a7a47;font-weight:600;">Resultado</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>
        </div>
        <div style="padding:.8em 1.2em;border-top:1px solid #eee;text-align:center;">
          <button onclick="document.getElementById('modal-historial-quiz').style.display='none'"
            style="background:#5a7a47;color:#fff;border:none;border-radius:1.5em;
                   padding:.5em 2em;font-size:.95rem;cursor:pointer;">
            Cerrar
          </button>
        </div>
      </div>
    `;

    modal.style.display = 'flex';
    setTimeout(() => modal.focus(), 100);
  }

  // API pública
  const api = {
    async init() {
      if (inicializado) return;

      if (!window.FIREBASE_CONFIG) {
        console.log('GestorUsuarios: Modo solo localStorage (FIREBASE_CONFIG no definido)');
        _actualizarBotonSesion(null);
        return;
      }

      try {
        const app = initializeApp(window.FIREBASE_CONFIG);
        auth = getAuth(app);
        db   = getFirestore(app);

        try {
          await getRedirectResult(auth);
        } catch (redirectErr) {
          console.warn('GestorUsuarios: getRedirectResult error', redirectErr);
        }

        onAuthStateChanged(auth, async (user) => {
          if (user) {
            usuarioActual = {
              uid:         user.uid,
              email:       user.email,
              displayName: user.displayName
            };
            await api.sincronizarDesdeNube();
          } else {
            usuarioActual = null;
          }

          _actualizarBotonSesion(usuarioActual);
          if (window.onAuthChange) window.onAuthChange(usuarioActual);
          if (typeof renderizarRutas === 'function') renderizarRutas();
        });

        inicializado = true;
        console.log('GestorUsuarios: Firebase inicializado correctamente');
      } catch (e) {
        console.warn('GestorUsuarios: Error al inicializar Firebase', e);
      }
    },

    isLoggedIn()      { return !!usuarioActual; },
    getCurrentUser()  { return usuarioActual;    },

    // Favoritos
    agregarFavorito(idRuta) {
      const favs = getFavLocal();
      if (!favs.includes(idRuta)) {
        favs.push(idRuta);
        setFavLocal(favs);
        api._pushToCloud({ favoritos: favs });
      }
    },
    eliminarFavorito(idRuta) {
      const favs = getFavLocal().filter(id => id !== idRuta);
      setFavLocal(favs);
      api._pushToCloud({ favoritos: favs });
    },
    toggleFavorito(idRuta) {
      if (api.esFavorito(idRuta)) { api.eliminarFavorito(idRuta); return false; }
      else                        { api.agregarFavorito(idRuta);  return true;  }
    },
    esFavorito(idRuta)  { return getFavLocal().includes(idRuta); },
    obtenerFavoritos()  { return getFavLocal(); },

    // Quiz
    guardarResultadoQuiz(aciertos, total = 10, fecha = null) {
      const resultados = getQuizLocal();
      resultados.push({ aciertos, total, fecha: fecha || new Date().toISOString() });
      setQuizLocal(resultados);
      api._pushToCloud({ quizResultados: resultados });
    },
    obtenerHistorialQuiz() { return getQuizLocal(); },
    mostrarHistorialQuiz() { _mostrarHistorialQuiz(); },

    // Sesión
    async iniciarSesionGoogle() {
      if (!auth) { alert('El inicio de sesión no está disponible ahora mismo.'); return; }
      const provider = new GoogleAuthProvider();
      try {
        // Si el popup falla, se intenta el flujo por redirección.
        await signInWithPopup(auth, provider);
      } catch (err) {
        if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request'
            || err.message?.includes('Cross-Origin')) {
          console.warn('GestorUsuarios: popup bloqueado, usando redirect', err.code);
          await signInWithRedirect(auth, provider);
        } else {
          console.error('GestorUsuarios: error en login', err);
        }
      }
    },

    async cerrarSesion() {
      if (!auth) return;
      await signOut(auth);
    },

    // Firestore
    async _pushToCloud(data) {
      if (!db || !usuarioActual) return;
      try {
        const ref = doc(db, 'perfil', usuarioActual.uid);
        await setDoc(ref, data, { merge: true });
      } catch (e) {
        console.warn('GestorUsuarios: Error al sincronizar con Firestore', e);
      }
    },

    async sincronizarDesdeNube() {
      if (!db || !usuarioActual) return;
      try {
        const ref      = doc(db, 'perfil', usuarioActual.uid);
        const snapshot = await getDoc(ref);

        if (snapshot.exists()) {
          const cloud = snapshot.data();

          const favCloud = cloud.favoritos      || [];
          const favLocal = getFavLocal();
          const mergedFav = [...new Set([...favCloud, ...favLocal])];
          setFavLocal(mergedFav);

          const quizCloud = cloud.quizResultados || [];
          const quizLocal = getQuizLocal();
          const mergedQuiz = [...quizLocal];
          for (const item of quizCloud) {
            if (!mergedQuiz.some(m => m.fecha === item.fecha && m.aciertos === item.aciertos)) {
              mergedQuiz.push(item);
            }
          }
          mergedQuiz.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
          setQuizLocal(mergedQuiz);

          await setDoc(ref, { favoritos: mergedFav, quizResultados: mergedQuiz }, { merge: true });
        } else {
          await setDoc(ref, { favoritos: getFavLocal(), quizResultados: getQuizLocal() });
        }
      } catch (e) {
        console.warn('GestorUsuarios: Error al sincronizar desde Firestore', e);
      }
    }
  };

  // Arranque automático
  // Se espera al siguiente tick para que FIREBASE_CONFIG esté disponible.
  setTimeout(() => api.init(), 0);

  window.GestorUsuarios = api;
  return api;
})();