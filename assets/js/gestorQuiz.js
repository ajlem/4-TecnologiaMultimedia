  let quizData = null;
  let quizPreguntas = [];
  let quizOrden = [];
  let quizRespuestas = [];
  let quizEstado = {
    actual: 0,
    seleccionada: null,
    comprobada: false,
    aciertos: 0,
    terminado: false
  };

  async function cargarQuiz() {
    const resp = await fetch('assets/json/preguntasQuiz.json');
    quizData = await resp.json();

    let preguntas = quizData.hasPart.slice();
    preguntas = preguntas.sort(() => Math.random() - 0.5);
    preguntas = preguntas.slice(0, 10);

    quizPreguntas = preguntas.map(q => {
      const opciones = q.suggestedAnswer.map(a => a.text);
      const correctaText = q.acceptedAnswer.text;
      const opcionesBarajadas = opciones.map((op, i) => ({op, i})).sort(() => Math.random() - 0.5);
      const opcionesFinal = opcionesBarajadas.map(o => o.op);
      const correctaIdx = opcionesBarajadas.findIndex(o => o.op === correctaText);
      return {
        pregunta: q.name,
        opciones: opcionesFinal,
        correcta: correctaIdx
      };
    });

    quizOrden = Array.from({length: 10}, (_, i) => i);
    quizRespuestas = Array(10).fill(null);
    quizEstado = {
      actual: 0,
      seleccionada: null,
      comprobada: false,
      aciertos: 0,
      terminado: false
    };

    renderQuizModal();
  }


  function renderQuizModal() {
    const root = document.getElementById('modal-quiz-root');
    root.style.display = 'block';
    let modal = root.querySelector('#modal-quiz');
    const preguntaIdx = quizOrden[quizEstado.actual];
    const pregunta = quizPreguntas[preguntaIdx];

    if (!modal) {
      root.innerHTML = `
        <div class="modal-placeholder open" id="modal-quiz" role="dialog" aria-modal="true" aria-labelledby="quiz-pregunta-txt" tabindex="-1">
          <div class="modal-box">
            <div class="modal-icon" aria-hidden="true">🎯</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.7rem;">
              <span id="quiz-pregunta-num" style="font-size:.98rem;color:#5a7a47;font-weight:600;"></span>
              <span id="quiz-nivel" style="font-size:.85rem;color:#888;"></span>
            </div>
            <h3 id="quiz-pregunta-txt" style="font-size:1.15rem;margin-bottom:1.1rem;"></h3>
            <div class="quiz-opciones" id="quiz-opciones" role="radiogroup" aria-label="Opciones de respuesta"></div>
            <div id="quiz-msg" aria-live="polite"></div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:.5em;">
              <button type="button" class="modal-close-btn" id="modal-close" aria-label="Salir del quiz">Salir</button>
              <button type="button" class="modal-close-btn" id="quiz-comprueba-btn" style="background:#5a7a47;color:#fff;" aria-label="Comprobar respuesta">Comprueba</button>
              <button type="button" class="modal-close-btn" id="quiz-next-btn" style="background:#5a7a47;color:#fff;display:none;" aria-label="Siguiente pregunta">Siguiente</button>
            </div>
          </div>
        </div>
      `;
      modal = root.querySelector('#modal-quiz');
    }

    document.getElementById('quiz-pregunta-num').textContent = `Pregunta ${quizEstado.actual+1}/10`;
    document.getElementById('quiz-nivel').textContent = '';
    document.getElementById('quiz-pregunta-txt').textContent = pregunta.pregunta;
    

    let opcionesHTML = '';
    pregunta.opciones.forEach((op, i) => {
      opcionesHTML += `<label class="quiz-opcion-btn${quizEstado.seleccionada === i ? ' selected' : ''}" tabindex="0" aria-checked="${quizEstado.seleccionada === i ? 'true' : 'false'}" role="radio"><input type="radio" name="quiz-opcion" value="${i}"${quizEstado.seleccionada === i ? ' checked' : ''} aria-label="${op}">${op}</label>`;
    });
    document.getElementById('quiz-opciones').innerHTML = opcionesHTML;
    document.getElementById('quiz-msg').innerHTML = '';
    
    document.getElementById('quiz-comprueba-btn').style.display = quizEstado.comprobada ? 'none' : '';
    document.getElementById('quiz-next-btn').style.display = quizEstado.comprobada ? '' : 'none';
    document.getElementById('quiz-next-btn').disabled = false;
    

    document.querySelectorAll('.quiz-opcion-btn').forEach((btn, idx) => {
      btn.onclick = () => {
        if (!quizEstado.comprobada) {
          quizEstado.seleccionada = idx;
          renderQuizModal();
        }
      };
      btn.onkeydown = (e) => {
        if (!quizEstado.comprobada && (e.key === 'Enter' || e.key === ' ')) {
          quizEstado.seleccionada = idx;
          renderQuizModal();
        }
      };
    });

    if (quizEstado.seleccionada === null) {
      const firstBtn = document.querySelector('.quiz-opcion-btn');
      if (firstBtn) setTimeout(() => firstBtn.focus(), 100);
    } else {
      const selBtn = document.querySelectorAll('.quiz-opcion-btn')[quizEstado.seleccionada];
      if (selBtn) setTimeout(() => selBtn.focus(), 100);
    }
    

    document.getElementById('quiz-comprueba-btn').onclick = () => {
      if (quizEstado.seleccionada === null) {
        document.querySelectorAll('.quiz-opcion-btn').forEach(btn => {
          btn.style.animation = 'shake .18s';
          setTimeout(() => btn.style.animation = '', 200);
        });
        document.getElementById('quiz-msg').innerHTML = '<span class="visually-hidden">Selecciona una opción antes de comprobar.</span>';
        return;
      }
      quizEstado.comprobada = true;
      quizRespuestas[quizEstado.actual] = quizEstado.seleccionada;
      const esCorrecta = quizEstado.seleccionada === pregunta.correcta;
      if (esCorrecta) quizEstado.aciertos++;
      let msg = esCorrecta ? '¡Correcto! 🎉' : 'Incorrecto. La respuesta es "' + pregunta.opciones[pregunta.correcta] + '".';
      document.getElementById('quiz-msg').innerHTML = `<div style="margin-top:1.2em;font-weight:600;color:${esCorrecta ? '#2d4c2a' : '#b85c00'};text-align:center;">${msg}</div>`;
      document.getElementById('quiz-comprueba-btn').style.display = 'none';
      document.getElementById('quiz-next-btn').style.display = '';
      document.querySelectorAll('.quiz-opcion-btn').forEach(btn => btn.onclick = null);
    };

    modal.onkeydown = (e) => {
      if (e.key === 'Escape') {
        mostrarConfirmSalir();
      }
    };
    

    document.getElementById('quiz-next-btn').onclick = () => {
      if (quizEstado.actual < 9) {
        quizEstado.actual++;
        quizEstado.seleccionada = null;
        quizEstado.comprobada = false;
        renderQuizModal();
      } else {
        quizEstado.terminado = true;
        GestorUsuarios.guardarResultadoQuiz(quizEstado.aciertos, 10);
        renderQuizResultado();
      }
    };
    
    document.getElementById('modal-close').onclick = () => {
      mostrarConfirmSalir();
    };
    setTimeout(() => { modal.focus(); }, 100);
  }

  function mostrarConfirmSalir() {
    const root = document.getElementById('modal-quiz-root');
    root.innerHTML += `
      <div id="modal-confirm-salir" role="dialog" aria-modal="true" aria-label="Confirmar salida del quiz" tabindex="-1" style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.45);z-index:10000;display:flex;align-items:center;justify-content:center;">
        <div style="background:#fff;padding:2em 1.5em;border-radius:10px;max-width:340px;width:90vw;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,0.13);">
          <div style="font-size:2.2rem;margin-bottom:.7em;" aria-hidden="true">❓</div>
          <div style="font-size:1.1rem;margin-bottom:1.2em;">¿Seguro que quieres salir?<br>Perderás tu progreso y las preguntas cambiarán.</div>
          <div style="display:flex;gap:1em;justify-content:center;">
            <button id="confirm-salir-no" class="modal-close-btn" style="background:#e0e6df;" aria-label="No salir">No</button>
            <button id="confirm-salir-si" class="modal-close-btn" style="background:#b85c00;color:#fff;" aria-label="Sí, salir">Sí, salir</button>
          </div>
        </div>
      </div>
    `;
    const confirmModal = document.getElementById('modal-confirm-salir');
    setTimeout(() => { confirmModal.focus(); }, 100);
    confirmModal.onkeydown = (e) => {
      if (e.key === 'Escape') {
        confirmModal.remove();
      }
    };
    document.getElementById('confirm-salir-no').onclick = () => {
      document.getElementById('modal-confirm-salir').remove();
    };
    document.getElementById('confirm-salir-si').onclick = () => {
      document.getElementById('modal-quiz-root').style.display = 'none';
      document.getElementById('modal-confirm-salir').remove();
      quizPreguntas = [];
      quizOrden = [];
      quizRespuestas = [];
      quizEstado = {actual:0,seleccionada:null,comprobada:false,aciertos:0,terminado:false};
    };
  }

  function renderQuizResultado() {
    const root = document.getElementById('modal-quiz-root');
    root.style.display = 'block';
    root.innerHTML = `
      <div class="modal-placeholder open" id="modal-quiz" role="dialog" aria-modal="true" aria-label="Resultado del quiz" tabindex="-1">
        <div class="modal-box" style="text-align:center;">
          <div class="modal-icon" aria-hidden="true">🏆</div>
          <h3 style="margin-bottom:1.2em;">¡Quiz completado!</h3>
          <div style="font-size:1.1rem;margin-bottom:1.2em;">Has acertado <strong>${quizEstado.aciertos}</strong> de 10 preguntas.</div>
          <button type="button" class="modal-close-btn" id="quiz-final-salir" style="background:#5a7a47;color:#fff;" aria-label="Salir del resultado">Salir</button>
        </div>
      </div>
    `;
    const modal = document.getElementById('modal-quiz');
    setTimeout(() => { modal.focus(); }, 100);
    modal.onkeydown = (e) => {
      if (e.key === 'Escape') {
        root.style.display = 'none';
        quizPreguntas = [];
        quizOrden = [];
        quizRespuestas = [];
        quizEstado = {actual:0,seleccionada:null,comprobada:false,aciertos:0,terminado:false};
      }
    };
    document.getElementById('quiz-final-salir').onclick = () => {
      root.style.display = 'none';
      quizPreguntas = [];
      quizOrden = [];
      quizRespuestas = [];
      quizEstado = {actual:0,seleccionada:null,comprobada:false,aciertos:0,terminado:false};
    };
  }

  document.getElementById('btn-quiz').addEventListener('click', function() {
    cargarQuiz();
  });