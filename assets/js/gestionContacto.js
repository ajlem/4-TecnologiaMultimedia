
const form = document.querySelector('.contacto-form');
const submitBtn = document.getElementById('btn-enviar');

let liveMsg = document.getElementById('contacto-live-msg');
if (!liveMsg) {
    liveMsg = document.createElement('div');
    liveMsg.id = 'contacto-live-msg';
    liveMsg.setAttribute('aria-live', 'polite');
    liveMsg.setAttribute('role', 'status');
    liveMsg.className = 'visually-hidden';
    form.appendChild(liveMsg);
}

const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const nombre = document.getElementById('cf-nombre').value.trim();
    const email = document.getElementById('cf-email').value.trim();
    const asunto = document.getElementById('cf-asunto').value;
    const mensaje = document.getElementById('cf-mensaje').value.trim();

    if (!nombre || !email || !asunto || !mensaje) {
        liveMsg.textContent = "Por favor, completa todos los campos.";
        liveMsg.classList.remove('visually-hidden');
        submitBtn.focus();
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        liveMsg.textContent = "Por favor, introduce un email válido.";
        liveMsg.classList.remove('visually-hidden');
        document.getElementById('cf-email').focus();
        return;
    }

    const formData = new FormData();
    formData.append("access_key", "YOUR_WEB3FORMS_ACCESS_KEY");
    formData.append("nombre", nombre);
    formData.append("email", email);
    formData.append("asunto", asunto);
    formData.append("mensaje", mensaje);

    const originalHTML = submitBtn.innerHTML;

    submitBtn.innerHTML = '<i class="bi bi-hourglass-split"></i> Enviando...';
    submitBtn.disabled = true;
    liveMsg.textContent = "Enviando mensaje...";
    liveMsg.classList.remove('visually-hidden');

    try {
        const response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            liveMsg.textContent = "¡Mensaje enviado con éxito! Te responderemos pronto.";
            document.getElementById('cf-nombre').value = '';
            document.getElementById('cf-email').value = '';
            document.getElementById('cf-asunto').value = '';
            document.getElementById('cf-mensaje').value = '';
            submitBtn.focus();
        } else {
            liveMsg.textContent = "Error: " + (data.message || "No se pudo enviar el mensaje.");
            submitBtn.focus();
        }

    } catch (error) {
        console.error("Error:", error);
        liveMsg.textContent = "Ha ocurrido un error. Por favor, inténtalo de nuevo más tarde.";
        submitBtn.focus();
    } finally {
        submitBtn.innerHTML = originalHTML;
        submitBtn.disabled = false;
    }
};

if (form) {
    form.addEventListener('submit', handleSubmit);
}
const inputs = document.querySelectorAll('#cf-nombre, #cf-email, #cf-mensaje');
inputs.forEach(input => {
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSubmit(e);
        }
    });
});
if (submitBtn) {
    submitBtn.addEventListener('click', handleSubmit);
}