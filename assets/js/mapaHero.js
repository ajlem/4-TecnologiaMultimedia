(function() {
    const mapDiv = document.getElementById('map');
    if (!mapDiv || !mapDiv.dataset.map) return;

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          obs.unobserve(mapDiv);
          cargarMapa();
        }
      });
    }, { rootMargin: '200px' });

    observer.observe(mapDiv);

    function cargarMapa() {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);

      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = initMap;
      document.body.appendChild(script);
    }

    function initMap() {
      mapDiv.style.background = '';
      const map = L.map('map').setView([39.65, 2.9], 10);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 16
      }).addTo(map);

      function agregarMarcadoresRutas(rutasArray) {
        if (!rutasArray || rutasArray.length === 0) return;

        const markers = [];
        rutasArray.forEach(ruta => {
          // Cada ruta tiene un array "puntos" con coordenadas [lng, lat]
          if (ruta.puntos && ruta.puntos.length > 0) {
            const primerPunto = ruta.puntos[0]; // [lng, lat]
            const latlng = [primerPunto[1], primerPunto[0]];
            const marker = L.marker(latlng).addTo(map)
              .bindPopup(`<strong>${ruta.nombre}</strong><br>${ruta.dificultad || ''} • ${ruta.km} km`);
            markers.push(marker);
          }
        });

        if (markers.length > 0) {
          const group = L.featureGroup(markers);
          map.fitBounds(group.getBounds().pad(0.2));
        }
      }

      if (window.rutas && window.rutas.length > 0) {
        agregarMarcadoresRutas(window.rutas);
      } else {
        // Si aún no están cargadas, se esperan al evento rutasCargadas.
        document.addEventListener('rutasCargadas', function(e) {
          agregarMarcadoresRutas(e.detail);
        }, { once: true });
      }

      setTimeout(() => map.invalidateSize(), 100);
    }
  })();