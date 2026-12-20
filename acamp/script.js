(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Scroll reveal: mantém os elementos observados para que a animação
  // volte ao estado inicial quando a pessoa rolar a página para cima.
  const revealItems = document.querySelectorAll("[data-reveal]");
  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle("is-visible", entry.isIntersecting);
      });
    }, {
      threshold: 0.12,
      rootMargin: "0px 0px -7% 0px"
    });
    revealItems.forEach((item) => revealObserver.observe(item));
  }

  // O CTA original migra para o topo direito depois que sai da primeira dobra.
  // Ele desaparece quando a chamada final para inscrição chega à tela.
  const floatingCta = document.querySelector(".hero-cta");
  const ctaOrigin = document.querySelector("#cta-origin");
  const finalCta = document.querySelector(".final-cta");

  if (floatingCta && ctaOrigin && finalCta && "IntersectionObserver" in window) {
    let originHasPassed = false;
    let finalIsVisible = false;

    const updateFloatingCta = () => {
      const shouldFloat = originHasPassed && !finalIsVisible;
      floatingCta.classList.toggle("is-floating", shouldFloat);
      floatingCta.classList.toggle("is-hidden", finalIsVisible);
    };

    const originObserver = new IntersectionObserver((entries) => {
      const entry = entries[0];
      originHasPassed = !entry.isIntersecting && entry.boundingClientRect.top < 0;
      updateFloatingCta();
    }, { threshold: 0.08 });

    const finalObserver = new IntersectionObserver((entries) => {
      finalIsVisible = entries[0].isIntersecting;
      updateFloatingCta();
    }, { threshold: 0.12 });

    originObserver.observe(ctaOrigin);
    finalObserver.observe(finalCta);
  }

  // As imagens são configuradas em photos.json. Assim, novas fotos podem
  // ser adicionadas à pasta acampPics sem alterar o layout da página.
  const photoSlots = document.querySelectorAll("[data-photo-index]");
  fetch("./photos.json")
    .then((response) => {
      if (!response.ok) throw new Error("Não foi possível carregar photos.json");
      return response.json();
    })
    .then((photos) => {
      if (!Array.isArray(photos)) return;

      photoSlots.forEach((slot) => {
        const index = Number(slot.dataset.photoIndex);
        const photo = photos[index];
        if (!photo || !photo.src) return;

        const image = document.createElement("img");
        image.src = photo.src;
        image.alt = photo.alt || "Registro do último Acamp";
        image.loading = index < 2 ? "eager" : "lazy";
        if (index === 0) image.fetchPriority = "high";
        image.decoding = "async";
        image.addEventListener("error", () => image.remove(), { once: true });

        const placeholder = slot.querySelector(".photo-placeholder");
        image.addEventListener("load", () => {
          if (placeholder) placeholder.hidden = true;
        }, { once: true });
        slot.appendChild(image);

        if (photo.caption) {
          const caption = document.createElement("figcaption");
          caption.className = "photo-caption";
          caption.textContent = photo.caption;
          slot.appendChild(caption);
        }
      });
    })
    .catch(() => {
      // Sem fotos cadastradas, os cartões gráficos permanecem como fallback.
    });

  // Depoimentos: a capa avança quando a seção entra na tela.
  // Depois, cada relato permanece por 40 segundos. Um toque pausa/retoma.
  const testimonialSlider = document.querySelector(".testimonials-slider");
  if (testimonialSlider) {
    const cover = testimonialSlider.querySelector(".testimonial-cover");
    const slides = Array.from(testimonialSlider.querySelectorAll(".testimonial-slide"));
    const progress = testimonialSlider.querySelector(".testimonial-progress i");
    const status = testimonialSlider.querySelector(".testimonial-status");
    const pauseHint = testimonialSlider.querySelector(".testimonial-pause-hint");
    let current = -1;
    let timer = null;
    let started = false;
    let paused = false;

    const showSlide = (index) => {
      current = index;
      cover.hidden = index !== -1;
      slides.forEach((slide, i) => { slide.hidden = i !== index; });
      testimonialSlider.classList.toggle("is-cover", index === -1);
      if (index >= 0) {
        status.textContent = "RELATO " + String(index + 1).padStart(2, "0") + " DE 04";
        testimonialSlider.setAttribute("aria-label", "Depoimento de " +
          slides[index].querySelector(".testimonial-person strong").textContent +
          ". Toque para " + (paused ? "continuar" : "pausar") + ".");
      } else {
        status.textContent = "HISTÓRIAS QUE FICAM";
        testimonialSlider.setAttribute("aria-label", "Depoimentos do Acamp. Toque para pausar ou continuar a apresentação.");
      }
      if (progress) progress.style.transform = "scaleX(0)";
    };

    const scheduleNext = () => {
      clearTimeout(timer);
      if (paused || !started) return;
      if (current === -1) {
        showSlide(0);
        scheduleNext();
        return;
      }
      if (progress) {
        progress.style.transition = "none";
        progress.style.transform = "scaleX(0)";
        requestAnimationFrame(() => {
          progress.style.transition = "transform 40s linear";
          progress.style.transform = "scaleX(1)";
        });
      }
      timer = setTimeout(() => {
        showSlide((current + 1) % slides.length);
        scheduleNext();
      }, 40000);
    };

    const togglePause = () => {
      if (!started) {
        started = true;
        paused = false;
        scheduleNext();
      } else {
        paused = !paused;
        if (paused) {
          clearTimeout(timer);
          if (progress) {
            const computed = getComputedStyle(progress);
            progress.style.transition = "none";
            progress.style.transform = computed.transform;
          }
        } else {
          scheduleNext();
        }
      }
      testimonialSlider.classList.toggle("is-paused", paused);
      status.textContent = paused ? "APRESENTAÇÃO PAUSADA" :
        (current < 0 ? "HISTÓRIAS QUE FICAM" : "RELATO " + String(current + 1).padStart(2, "0") + " DE 04");
      pauseHint.textContent = paused ? "TOQUE PARA CONTINUAR" : "TOQUE PARA PAUSAR";
      testimonialSlider.setAttribute("aria-label", paused
        ? "Apresentação pausada. Toque para continuar."
        : "Apresentação automática de depoimentos. Toque para pausar.");
    };

    const nextButton = testimonialSlider.querySelector(".testimonial-next");
    const goToNextSlide = () => {
      started = true;
      paused = false;
      showSlide(current < 0 ? 0 : (current + 1) % slides.length);
      testimonialSlider.classList.remove("is-paused");
      pauseHint.textContent = "TOQUE PARA PAUSAR";
      scheduleNext();
    };

    if (nextButton) {
      nextButton.addEventListener("click", (event) => {
        event.stopPropagation();
        goToNextSlide();
      });
    }

    testimonialSlider.addEventListener("click", togglePause);
    testimonialSlider.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        togglePause();
      }
    });

    if ("IntersectionObserver" in window) {
      const testimonialObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !started) {
            started = true;
            scheduleNext();
          } else if (!entry.isIntersecting && started && !paused) {
            clearTimeout(timer);
          } else if (entry.isIntersecting && started && !paused) {
            scheduleNext();
          }
        });
      }, { threshold: 0.35 });
      testimonialObserver.observe(testimonialSlider);
    } else {
      started = true;
      scheduleNext();
    }
  }

})();
