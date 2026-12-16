  // Chaque type de transition reçoit une progression de 0 à 1 et anime
  // les deux couches (mountain1 = arrière-plan, mountain2 = premier plan)
  // à sa manière. Pour en ajouter une nouvelle : un nouveau "case".
  const transitions = {

    // Les montagnes montent depuis le bas, le premier plan plus vite.
    rise(m1, m2, progress){
      const p1 = progress;
      const p2 = Math.min(progress * 1.6, 1);
      m1.style.transform = `translateY(${100 - p1 * 100}%)`;
      m2.style.transform = `translateY(${100 - p2 * 100}%)`;
    },

    // Effet "ciseaux" : l'arrière-plan arrive de la gauche,
    // le premier plan de la droite, et ils se rejoignent au centre.
    slide(m1, m2, progress){
      const p1 = progress;
      const p2 = Math.min(progress * 1.5, 1);
      m1.style.transform = `translateX(${-100 + p1 * 100}%)`;
      m2.style.transform = `translateX(${100 - p2 * 100}%)`;
    },

    // Effet "approche" : les montagnes grossissent depuis le lointain,
    // comme si on s'en rapprochait, avec un léger décalage entre les deux.
    zoom(m1, m2, progress){
      const p1 = progress;
      const p2 = Math.min(progress * 1.4, 1);
      const scale1 = 0.4 + p1 * 0.6;
      const scale2 = 0.15 + p2 * 0.85;
      m1.style.transform = `translateY(${(1 - p1) * 15}%) scale(${scale1})`;
      m1.style.opacity = Math.min(p1 * 1.8, 1);
      m2.style.transform = `translateY(${(1 - p2) * 10}%) scale(${scale2})`;
      m2.style.opacity = Math.min(p2 * 1.8, 1);
    }
  };

  // Ramène une progression 0→1 sur un sous-intervalle [start, end],
  // pour pouvoir séquencer plusieurs animations dans le même scroll.
  function mapProgress(p, start, end){
    return Math.min(Math.max((p - start) / (end - start), 0), 1);
  }

  // Si l'utilisateur a demandé à réduire les animations (réglage système),
  // on affiche directement l'état final de chaque scène, sans mouvement.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const updaters = [];

  // ---------- Accueil : la tête en l'air, puis on baisse la tête ----------
  const RATIO_PHOTO = 2134 / 1600;   // hauteur / largeur de tes 2 images

  const easeOutCubic  = t => 1 - Math.pow(1 - t, 3);
  const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;

  function setupSky(pin){
    const hero   = pin.querySelector('.hero');
    const camera = pin.querySelector('.camera');
    const front  = pin.querySelector('.photo-front');
    const title  = pin.querySelector('.sky-title');
    let vh = 0, pan = 0;

    // Taille de la caméra : au moins la largeur de l'écran, et assez haute
    // (1,6 écran) pour qu'il y ait du chemin à parcourir en baissant la tête.
    function layout(){
      const vw = hero.clientWidth;
      vh = hero.clientHeight;
      const w = Math.max(vw, vh * 1.6 / RATIO_PHOTO);
      const h = w * RATIO_PHOTO;
      camera.style.width  = w + 'px';
      camera.style.height = h + 'px';
      camera.style.left   = (vw - w) / 2 + 'px';
      title.style.height  = vh + 'px';
      pan = (h - vh) * 0.75;   // où on s'arrête : 0 = tout en haut, 1 = tout en bas
                               // (0.75 = on garde la montagne en haut ET le sentier en bas)
    }

    function render(progress){
      // 1) La caméra descend du ciel vers le chemin (départ et arrivée en douceur).
      const look = easeInOutSine(mapProgress(progress, 0, 0.9));
      camera.style.transform = `translateY(${-look * pan}px)`;

      // 2) Le premier plan arrive par le bas, plus vite que le décor
      //    (ce qui est proche bouge plus vite), et "atterrit" en ralentissant.
      //    Il atterrit assez tôt (avant 65 % du scroll) pour cacher la zone floue.
      const land = easeOutCubic(mapProgress(progress, 0.05, 0.65));
      front.style.transform = `translateY(${(1 - land) * vh * 1.15}px)`;

      // 3) Le prénom se dissipe comme une écriture dans le ciel.
      const fade = mapProgress(progress, 0.3, 0.6);
      title.style.opacity = 1 - fade;
      title.style.filter  = fade > 0 ? `blur(${fade * 8}px)` : 'none';
      title.style.visibility = fade >= 1 ? 'hidden' : '';   // icônes invisibles = non cliquables
    }

    function update(){
      const rect = pin.getBoundingClientRect();
      const scrollable = pin.offsetHeight - hero.offsetHeight;
      render(Math.min(Math.max(-rect.top / scrollable, 0), 1));
    }

    layout();
    if (reduceMotion){
      // Sans animation : on affiche directement la vue finale (sentier),
      // et on ramène le prénom dans l'écran.
      const still = () => {
        layout();
        render(1);
        title.style.opacity = 1;
        title.style.filter = 'none';
        title.style.visibility = '';
        title.style.transform = `translateY(${pan}px)`;
      };
      still();
      window.addEventListener('resize', still);
      return;
    }
    window.addEventListener('resize', layout);
    updaters.push(update);
    setupMouseParallax(hero, pin.querySelector('.photo-back'), front, title);
  }

  // ---------- Parallaxe à la souris ----------
  // Chaque calque glisse légèrement à l'opposé de la souris : plus il est
  // proche, plus il bouge (arrière-plan < prénom < premier plan).
  // On utilise la propriété CSS "translate", qui s'ajoute au "transform"
  // déjà utilisé par le scroll au lieu de l'écraser.
  // Uniquement sur ordinateur (souris), pas sur téléphone ni tablette.
  function setupMouseParallax(hero, back, front, title){
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    // Amplitude max en pixels quand la souris est au bord de l'écran.
    const AMP = {
      back:  { x: 10, y: 8  },
      title: { x: 16, y: 10 },
      front: { x: 28, y: 16 },
    };

    // Le premier plan est très légèrement agrandi pour que ses bords
    // ne laissent jamais voir l'arrière-plan quand il se décale.
    front.style.scale = '1.03';
    back.style.translate = `0px ${-AMP.back.y}px`;   // position de repos (évite un saut au 1er mouvement)

    let targetX = 0, targetY = 0;   // position de la souris (-1 → 1)
    let x = 0, y = 0;               // position lissée qui la rattrape
    let running = false;

    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      targetX = ((e.clientX - r.left) / r.width)  * 2 - 1;
      targetY = ((e.clientY - r.top)  / r.height) * 2 - 1;
      start();
    });
    hero.addEventListener('pointerleave', () => { targetX = 0; targetY = 0; start(); });

    function start(){
      if (!running){ running = true; requestAnimationFrame(tick); }
    }

    function tick(){
      // Lissage : on parcourt 8 % de la distance restante à chaque image,
      // ce qui donne un mouvement souple avec un léger retard.
      x += (targetX - x) * 0.08;
      y += (targetY - y) * 0.08;

      // L'arrière-plan est calé en haut : il ne descend jamais (y ≤ 0),
      // sinon on verrait un vide au-dessus du ciel.
      back.style.translate  = `${-x * AMP.back.x}px ${(-y - 1) * AMP.back.y}px`;
      title.style.translate = `${-x * AMP.title.x}px ${-y * AMP.title.y}px`;
      front.style.translate = `${-x * AMP.front.x}px ${-y * AMP.front.y}px`;

      // On s'arrête quand la position est atteinte (pas de calcul inutile).
      if (Math.abs(targetX - x) > 0.001 || Math.abs(targetY - y) > 0.001){
        requestAnimationFrame(tick);
      } else {
        running = false;
      }
    }
  }

  document.querySelectorAll('.sky-pin').forEach(setupSky);

  document.querySelectorAll('.hero-pin:not(.sky-pin)').forEach((pin) => {
    const hero = pin.querySelector('.hero');
    const wave1 = pin.querySelector('.wave-1');
    const wave2 = pin.querySelector('.wave-2');
    const mountain1 = pin.querySelector('.mountain-1');
    const mountain2 = pin.querySelector('.mountain-2');
    const type = pin.dataset.transition || 'rise';
    const animate = transitions[type];
    const isFirst = false; // le premier chapitre (accueil) est géré par setupSky

    // Le zoom part du centre plutôt que du bas, pour un effet d'approche cohérent.
    if (type === 'zoom'){
      mountain1.style.transformOrigin = 'center center';
      mountain2.style.transformOrigin = 'center center';
    }

    function update(){
      const rect = pin.getBoundingClientRect();
      const heroHeight = hero.offsetHeight;
      const scrollableDistance = pin.offsetHeight - heroHeight;
      const progress = Math.min(Math.max(-rect.top / scrollableDistance, 0), 1);

      if (!isFirst){
        // Phase 1 (0 → 65% du scroll de la scène, sur un conteneur de
        // 450vh) : la vague (chapitre 2) ou le nuage (chapitre 3), qui
        // recouvrent tout au départ, reculent très lentement vers le
        // HAUT et sortent de l'écran — la couche de premier plan recule
        // un peu plus vite que celle de fond, révélant le titre et
        // l'image depuis le bas de l'écran vers le haut.
        const wp1 = mapProgress(progress, 0, 0.65);
        const wp2 = Math.min(mapProgress(progress, 0, 0.65) * 1.1, 1);
        wave1.style.transform = `translateY(${-wp1 * 100}%) scaleY(-1)`;
        wave2.style.transform = `translateY(${-wp2 * 100}%) scaleY(-1)`;
      }

      // Phase 2 (60% → 100% du scroll de la scène) : les montagnes
      // jouent leur transition, avec un léger recouvrement pour que
      // ça s'enchaîne sans à-coup avec la phase 1.
      const mountainProgress = isFirst ? progress : mapProgress(progress, 0.6, 1);
      animate(mountain1, mountain2, mountainProgress);
    }

    updaters.push(update);
  });

  if (reduceMotion){
    document.documentElement.classList.add('reduce-motion');
  } else {
    // Un seul écouteur pour toutes les scènes, et au plus une mise à jour
    // par image affichée (requestAnimationFrame) : le scroll reste fluide.
    let ticking = false;
    const updateAll = () => { updaters.forEach(fn => fn()); ticking = false; };
    const requestUpdate = () => {
      if (!ticking){ ticking = true; requestAnimationFrame(updateAll); }
    };
    window.addEventListener('scroll', requestUpdate, { passive:true });
    window.addEventListener('resize', requestUpdate);
    updateAll();
  }
