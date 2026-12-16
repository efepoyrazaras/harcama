/* Hareket sistemi: spring, hız, momentum ve esneme.
   CSS tarafındaki karşılıkları styles.css'in başındaki token'larda (--spring, --dur-*). */

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* Apple'ın iki parametresi: response (saniye, ne kadar çabuk) ve damping (1 = taşmaz).
   Dokunuşla başlayan her şey 1.0; yalnızca bir fiskeyle bırakılan şey biraz esneyebilir. */
export const SPRING = {
  quick: { response: 0.2, damping: 1 },
  default: { response: 0.3, damping: 1 },
  soft: { response: 0.4, damping: 1 },
  flick: { response: 0.32, damping: 0.86 }
};

/* CSS/WAAPI için aynı kritik sönümlü eğri (styles.css --spring ile birebir). */
export const EASE = {
  spring:
    'linear(0, 0.0074 4.2%, 0.042 8.3%, 0.108 12.5%, 0.199 16.7%, 0.3048 20.8%, 0.4152 25%, 0.5218 29.2%, 0.619 33.3%, 0.7035 37.5%, 0.7741 41.7%, 0.8313 45.8%, 0.8763 50%, 0.9109 54.2%, 0.9368 58.3%, 0.9558 62.5%, 0.9696 66.7%, 0.9793 70.8%, 0.9861 75%, 0.9908 79.2%, 0.994 83.3%, 0.9961 87.5%, 0.9984 95.8%, 1)',
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  in: 'cubic-bezier(0.55, 0, 0.75, 0.2)'
};
if (!window.CSS?.supports?.('transition-timing-function', EASE.spring)) EASE.spring = EASE.out;

/* Kritik sönümlü spring'in yerleşme süresi (ms): CSS --dur-* değerleri bundan türetildi. */
export const springMs = (response) => Math.round((9.23 / (2 * Math.PI)) * response * 1000);

/**
 * Tek eksenli spring. O anki değerden ve hızdan başlar; her an yeni hedefe yönlendirilebilir.
 * velocity: birim/saniye (px/s). onUpdate(value) her karede çağrılır.
 */
export function spring({ from, to, velocity = 0, response = 0.3, damping = 1, precision = 0.5, onUpdate, onComplete }) {
  let x = from;
  let v = velocity;
  let target = to;
  let raf = 0;
  let last = 0;
  let done = false;

  const finish = () => {
    done = true;
    x = target;
    v = 0;
    onUpdate?.(x);
    onComplete?.();
  };

  if (reducedMotion()) {
    queueMicrotask(finish);
  } else {
    const k = Math.pow((2 * Math.PI) / response, 2);
    const c = (4 * Math.PI * damping) / response;
    const step = (now) => {
      if (done) return;
      // Sekme arka plandaysa ya da kare kaçtıysa büyük adımı küçük parçalara böl
      let dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240);
        v += (-k * (x - target) - c * v) * h;
        x += v * h;
        dt -= h;
      }
      if (Math.abs(x - target) < precision && Math.abs(v) < precision * 10) {
        finish();
        return;
      }
      onUpdate?.(x);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  return {
    stop() {
      done = true;
      cancelAnimationFrame(raf);
    },
    retarget(next) {
      target = next;
    },
    get value() {
      return x;
    },
    get velocity() {
      return v;
    },
    get running() {
      return !done;
    }
  };
}

/* Apple'ın momentum projeksiyonu: parmak bırakıldığında nesnenin duracağı nokta. */
export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/* Sınırın ötesinde artan direnç. */
export function rubberband(overshoot, dimension, constant = 0.55) {
  const sign = Math.sign(overshoot);
  const o = Math.abs(overshoot);
  return (sign * (o * dimension * constant)) / (dimension + constant * o);
}

/* Son ~100 ms'lik konumlardan bırakma hızını hesaplar (px/s). */
export function velocityTracker() {
  let samples = [];
  return {
    reset() {
      samples = [];
    },
    add(value, t = performance.now()) {
      samples.push([t, value]);
      while (samples.length > 2 && t - samples[0][0] > 100) samples.shift();
    },
    get() {
      if (samples.length < 2) return 0;
      const [t0, v0] = samples[0];
      const [t1, v1] = samples[samples.length - 1];
      // Parmak bir süre durup sonra bırakıldıysa hız yoktur
      if (performance.now() - t1 > 80 || t1 === t0) return 0;
      return ((v1 - v0) / (t1 - t0)) * 1000;
    }
  };
}

/**
 * Bir öğeyi ekrandaki o anki görünümünden (opacity/transform) yeni duruma taşır.
 * Yarıda kesilen bir animasyonun üstüne gelince sıçramaz.
 */
export function animateFromCurrent(el, to, { from, duration = springMs(SPRING.default.response), easing = EASE.spring } = {}) {
  if (!from) {
    const cs = getComputedStyle(el);
    from = { opacity: cs.opacity, transform: cs.transform };
  }
  el.getAnimations().forEach((a) => a.cancel());
  const anim = el.animate([from, to], { duration: reducedMotion() ? Math.min(duration, 160) : duration, easing, fill: 'forwards' });
  return anim;
}

/* Hatalı girişte kısa, sönümlü bir yatay sallanma. */
export function shake(el) {
  if (!el || reducedMotion()) return;
  el.animate(
    [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(1px)' }, { transform: 'none' }],
    { duration: 300, easing: 'ease-out' }
  );
}
