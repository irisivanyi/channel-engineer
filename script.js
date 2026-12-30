document.addEventListener('DOMContentLoaded', () => {
  const container = document.querySelector('.container');
  const trailContainer = document.createElement('div');
  trailContainer.classList.add('logo-trail');
  container.appendChild(trailContainer);

  let lastPosition = { x: 0, y: 0 };
  let lastImageChangePosition = { x: 0, y: 0 };
  let cumulativeDistance = 0; // Track total distance since last image change
  let currentImageIndex = 0;
  let lastTrailTime = 0;
  let mainImage = null;
  let isInitialized = false;
  let trailCount = 0;
  let lastUpdateTime = 0;
  let isFCycling = false; // Track if 'F' is held
  let cycleInterval = null; // Interval for holding 'F'
  const MAX_TRAILS = 5; // Limit simultaneous trail elements
  let pendingMove = null; // Store latest move event
  let originalImageUrls = []; // Store original image URLs
  
  const IMAGE_CHANGE_DISTANCE = 200; // Fixed distance for image change
  const TRAIL_DELAY = window.innerWidth < 768 ? 200 : 250; // Balanced for smoothness
  const CYCLE_INTERVAL = 300; // Delay for holding 'F' (ms)
  let images = [];

  // Default channel setup
  const DEFAULT_SLUG = "it-s-like-the-rick-and-virgil-of-graphics";
  const PROFILE_SLUG = "iris-ivanyi";
  // Channel slugs that never enter the Change channel rotation.
  const EXCLUDED_CHANNEL_SLUGS = [
    "digital-architecture-jonns6gjeey",
    "hyperchannelstructure",
    "ppl-i-d-hire",
    "live-gently-with-intensity"
  ];
  const excludedChannelSlugs = new Set(EXCLUDED_CHANNEL_SLUGS);
  const changeChannelBtn = document.getElementById('change-channel-btn');
  const buttonContent = changeChannelBtn.querySelector('.btn-content');
  const buttonWords = [...changeChannelBtn.querySelectorAll('.btn-word')];
  const CONFIRMATION_MS = 1400;
  const MORPH_IN_MS = 160;
  const MORPH_OUT_MS = 240;
  const MORPH_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let morphToken = 0;
  let currentChannelSlug = DEFAULT_SLUG;
  let profileChannelSlugs = [];
  let remainingChannelSlugs = [];
  let skippedChannelSlugs = new Set();
  let isChannelLoading = false;
  let confirmationTimer = null;
  const channelCache = new Map();
  const channelRequests = new Map();
  let profileChannelsPromise = null;
  let prefetchPromise = null;

  function measureButtonMetrics() {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit;';
    changeChannelBtn.appendChild(probe);

    probe.textContent = 'C';
    const upperWidth = probe.getBoundingClientRect().width;
    probe.textContent = 'c';
    const lowerWidth = probe.getBoundingClientRect().width;
    probe.textContent = 'd';
    const dWidth = probe.getBoundingClientRect().width;
    probe.textContent = ' ';
    const gapWidth = probe.getBoundingClientRect().width;
    probe.remove();

    changeChannelBtn.style.setProperty('--btn-case-upper-width', `${upperWidth}px`);
    changeChannelBtn.style.setProperty('--btn-case-lower-width', `${lowerWidth}px`);
    changeChannelBtn.style.setProperty('--btn-d-width', `${dWidth}px`);
    changeChannelBtn.style.setProperty('--btn-word-gap', `${gapWidth}px`);
  }

  function clearMorphStyles() {
    buttonContent.style.transition = 'none';
    buttonContent.style.transform = '';
    buttonWords.forEach(word => {
      word.style.transition = 'none';
      word.style.transform = '';
    });
    const letterD = changeChannelBtn.querySelector('.btn-letter-d');
    letterD.style.transition = '';
    letterD.style.width = '';
    letterD.style.opacity = '';
    letterD.style.transform = '';
  }

  function morphButtonLabel(confirmed) {
    const duration = reduceMotion.matches ? 0 : (confirmed ? MORPH_IN_MS : MORPH_OUT_MS);
    const token = ++morphToken;
    const letterD = changeChannelBtn.querySelector('.btn-letter-d');
    const contentFrom = buttonContent.getBoundingClientRect();
    const wordsFrom = buttonWords.map(word => word.getBoundingClientRect());
    const dFromWidth = letterD.getBoundingClientRect().width;

    buttonContent.getAnimations().forEach(animation => animation.cancel());
    buttonWords.forEach(word => word.getAnimations().forEach(animation => animation.cancel()));
    clearMorphStyles();
    changeChannelBtn.classList.add('is-measuring');
    changeChannelBtn.classList.toggle('is-confirmed', confirmed);
    changeChannelBtn.setAttribute('aria-label', confirmed ? 'Channel changed' : 'Change channel');

    if (!duration) {
      changeChannelBtn.classList.remove('is-measuring');
      return;
    }

    const contentTo = buttonContent.getBoundingClientRect();
    const wordsTo = buttonWords.map(word => word.getBoundingClientRect());
    const contentDx = contentFrom.left - contentTo.left;
    const contentDy = contentFrom.top - contentTo.top;

    buttonContent.style.transform = `translate(${contentDx}px, ${contentDy}px)`;
    buttonWords.forEach((word, index) => {
      const fromRel = wordsFrom[index].left - contentFrom.left;
      const toRel = wordsTo[index].left - contentTo.left;
      word.style.transform = `translate(${fromRel - toRel}px, 0)`;
    });

    if (confirmed) {
      letterD.style.transition = 'none';
      letterD.style.opacity = '0';
      letterD.style.transform = 'translateX(-0.18em)';
    } else {
      letterD.style.transition = 'none';
      letterD.style.width = `${dFromWidth}px`;
      letterD.style.opacity = '1';
      letterD.style.transform = 'none';
    }

    changeChannelBtn.classList.remove('is-measuring');
    buttonContent.getBoundingClientRect();

    requestAnimationFrame(() => {
      if (token !== morphToken) return;
      buttonContent.style.transition = 'none';
      buttonContent.style.transform = '';
      buttonContent.animate(
        [
          { transform: `translate(${contentDx}px, ${contentDy}px)` },
          { transform: 'translate(0, 0)' }
        ],
        { duration, easing: MORPH_EASE, fill: 'none' }
      );
      buttonWords.forEach((word, index) => {
        const fromRel = wordsFrom[index].left - contentFrom.left;
        const toRel = wordsTo[index].left - contentTo.left;
        const dx = fromRel - toRel;
        const arc = word.classList.contains('btn-word-channel')
          ? (confirmed ? -11 : 11)
          : (confirmed ? 11 : -11);
        word.style.transition = 'none';
        word.style.transform = '';
        word.animate(
          [
            { transform: `translate(${dx}px, 0)` },
            { transform: `translate(${dx / 2}px, ${arc}px)` },
            { transform: 'translate(0, 0)' }
          ],
          { duration, easing: MORPH_EASE, fill: 'none' }
        );
      });
      letterD.style.transition = `width ${duration}ms ${MORPH_EASE}, opacity ${duration}ms ${MORPH_EASE}, transform ${duration}ms ${MORPH_EASE}`;
      letterD.style.width = confirmed ? '' : '0px';
      letterD.style.opacity = confirmed ? '' : '0';
      letterD.style.transform = confirmed ? '' : 'translateX(-0.18em)';
    });
  }

  function clearChannelConfirmation() {
    if (confirmationTimer) {
      clearTimeout(confirmationTimer);
      confirmationTimer = null;
    }
    if (!changeChannelBtn.classList.contains('is-confirmed')) {
      return;
    }

    changeChannelBtn.classList.add('is-leaving-confirmed');
    morphButtonLabel(false);
    setTimeout(() => {
      changeChannelBtn.classList.remove('is-leaving-confirmed');
      clearMorphStyles();
    }, reduceMotion.matches ? 0 : MORPH_OUT_MS);
  }

  function showChannelConfirmation() {
    if (confirmationTimer) {
      clearTimeout(confirmationTimer);
      confirmationTimer = null;
    }
    changeChannelBtn.classList.remove('is-leaving-confirmed');
    morphButtonLabel(true);
    confirmationTimer = setTimeout(() => {
      confirmationTimer = null;
      clearChannelConfirmation();
    }, CONFIRMATION_MS);
  }

  function shuffleInPlace(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }

  function refillChannelQueue() {
    remainingChannelSlugs = profileChannelSlugs.filter(
      slug => slug !== currentChannelSlug &&
        !skippedChannelSlugs.has(slug) &&
        !excludedChannelSlugs.has(slug)
    );
    shuffleInPlace(remainingChannelSlugs);
  }

  async function fetchProfileChannelSlugs() {
    const slugs = [];
    let page = 1;
    const perPage = 100;
    let hasMorePages = true;

    while (hasMorePages) {
      const response = await fetch(
        `https://api.are.na/v3/users/${PROFILE_SLUG}/contents?type=Channel&page=${page}&per=${perPage}`
      );
      if (!response.ok) {
        throw new Error(`Profile channels request failed: ${response.status}`);
      }

      const data = await response.json();
      const channels = Array.isArray(data.data) ? data.data : [];
      channels.forEach(channel => {
        if (
          channel?.type === 'Channel' &&
          channel.slug &&
          channel.visibility !== 'private' &&
          !excludedChannelSlugs.has(channel.slug)
        ) {
          slugs.push(channel.slug);
        }
      });

      hasMorePages = Boolean(data.meta?.has_more_pages);
      page++;
    }

    return [...new Set(slugs)];
  }

  function ensureProfileChannelSlugs() {
    if (profileChannelSlugs.length) {
      return Promise.resolve(profileChannelSlugs);
    }
    if (!profileChannelsPromise) {
      profileChannelsPromise = fetchProfileChannelSlugs()
        .then(slugs => {
          profileChannelSlugs = slugs;
          if (!remainingChannelSlugs.length) {
            refillChannelQueue();
          }
          return profileChannelSlugs;
        })
        .catch(error => {
          profileChannelsPromise = null;
          throw error;
        });
    }
    return profileChannelsPromise;
  }

  const CHANNEL_CACHE_KEY = 'channel-engineer:channel-cache:v1';
  const boot = window.__channelBoot || null;

  function displayUrlForBlock(block) {
    return block.image?.display?.url || block.image?.large?.url || block.image?.original?.url || null;
  }

  function readStoredChannel(slug) {
    try {
      const stored = JSON.parse(localStorage.getItem(CHANNEL_CACHE_KEY) || 'null');
      const entry = stored?.[slug];
      if (!entry?.images?.length || !entry?.originalImageUrls?.length) return null;
      return {
        status: 'loaded',
        images: entry.images.slice(),
        originalImageUrls: entry.originalImageUrls.slice()
      };
    } catch (error) {
      return null;
    }
  }

  function writeStoredChannel(slug, channelData) {
    if (channelData?.status !== 'loaded') return;
    try {
      const stored = JSON.parse(localStorage.getItem(CHANNEL_CACHE_KEY) || '{}') || {};
      stored[slug] = {
        images: channelData.images,
        originalImageUrls: channelData.originalImageUrls,
        savedAt: Date.now()
      };
      localStorage.setItem(CHANNEL_CACHE_KEY, JSON.stringify(stored));
    } catch (error) {
      // Ignore quota or private-mode failures.
    }
  }

  function preloadImages(urls, limit = urls.length) {
    urls.slice(0, limit).forEach(url => {
      const img = new Image();
      img.src = url;
    });
  }

  async function readChannelPage(slug, page, perPage) {
    if (
      slug === DEFAULT_SLUG &&
      page === 1 &&
      boot?.firstPage
    ) {
      const pending = boot.firstPage;
      boot.firstPage = null;
      const data = await pending;
      if (data) return { ok: true, data };
    }

    const response = await fetch(
      `https://api.are.na/v2/channels/${slug}/contents?page=${page}&per=${perPage}`
    );
    if (!response.ok) {
      return { ok: false, status: response.status };
    }
    return { ok: true, data: await response.json() };
  }

  function collectPageImages(data) {
    const contents = Array.isArray(data?.contents) ? data.contents : [];
    const imageBlocks = contents.filter(block => displayUrlForBlock(block) && block.image?.original?.url);
    return {
      contents,
      images: imageBlocks.map(displayUrlForBlock),
      originalImageUrls: imageBlocks.map(block => block.image.original.url)
    };
  }

  async function fetchChannelImages(slug, onPartial) {
    let page = 1;
    const perPage = 100;
    let hasMorePages = true;
    const nextImages = [];
    const nextOriginalImageUrls = [];
    let published = false;

    while (hasMorePages) {
      try {
        const pageResult = await readChannelPage(slug, page, perPage);
        if (!pageResult.ok) {
          console.error("API Error:", pageResult.status);
          if (published) break;
          return {
            status: pageResult.status >= 500 ? 'error' : 'unreadable',
            images: [],
            originalImageUrls: []
          };
        }
        const data = pageResult.data;
        if (data.message) {
          console.error("API Error:", data.message);
          if (published) break;
          return { status: 'unreadable', images: [], originalImageUrls: [] };
        }

        const pageImages = collectPageImages(data);
        nextImages.push(...pageImages.images);
        nextOriginalImageUrls.push(...pageImages.originalImageUrls);
        hasMorePages = pageImages.contents.length === perPage;
        page++;

        if (!published && nextImages.length > 0) {
          published = true;
          const partialImages = nextImages.slice();
          const partialOriginals = nextOriginalImageUrls.slice();
          shuffleArrays(partialImages, partialOriginals);
          onPartial?.({
            status: 'loaded',
            images: partialImages,
            originalImageUrls: partialOriginals,
            complete: !hasMorePages
          });
        }
      } catch (error) {
        console.error("Fetch Error:", error);
        if (published) break;
        return { status: 'error', images: [], originalImageUrls: [] };
      }
    }

    if (nextImages.length > 0) {
      shuffleArrays(nextImages, nextOriginalImageUrls);
      const result = {
        status: 'loaded',
        images: nextImages,
        originalImageUrls: nextOriginalImageUrls,
        complete: true
      };
      onPartial?.(result);
      return result;
    }
    console.error("No images found");
    return { status: 'empty', images: [], originalImageUrls: [] };
  }

  function getChannelImages(slug, { onPartial } = {}) {
    if (channelCache.has(slug) && channelCache.get(slug).complete !== false) {
      const cached = channelCache.get(slug);
      onPartial?.(cached);
      return Promise.resolve(cached);
    }
    if (channelRequests.has(slug)) {
      return channelRequests.get(slug).then(result => {
        onPartial?.(result);
        return result;
      });
    }

    const request = fetchChannelImages(slug, partial => {
      channelCache.set(slug, partial);
      writeStoredChannel(slug, partial);
      if (partial.status === 'loaded') {
        preloadImages(partial.images, 4);
      }
      onPartial?.(partial);
    }).then(result => {
      channelRequests.delete(slug);
      if (result.status !== 'error') {
        channelCache.set(slug, result);
        writeStoredChannel(slug, result);
      }
      return result;
    }).catch(error => {
      channelRequests.delete(slug);
      throw error;
    });
    channelRequests.set(slug, request);
    return request;
  }

  function preferVisibleImage(channelData, visibleUrl) {
    if (!visibleUrl) return channelData;
    const index = channelData.images.indexOf(visibleUrl);
    if (index <= 0) return channelData;
    const imagesCopy = channelData.images.slice();
    const originalsCopy = channelData.originalImageUrls.slice();
    [imagesCopy[0], imagesCopy[index]] = [imagesCopy[index], imagesCopy[0]];
    [originalsCopy[0], originalsCopy[index]] = [originalsCopy[index], originalsCopy[0]];
    return { ...channelData, images: imagesCopy, originalImageUrls: originalsCopy };
  }

  function applyChannelImages(slug, channelData, { keepVisible = false } = {}) {
    const visibleUrl = keepVisible && mainImage?.src ? mainImage.src : null;
    const nextData = preferVisibleImage(channelData, visibleUrl);
    images = nextData.images.slice();
    originalImageUrls = nextData.originalImageUrls.slice();
    currentChannelSlug = slug;
    currentImageIndex = 0;
    preloadImages(images.slice(1), 4);
    initializeCursorImage();
    writeStoredChannel(slug, { status: 'loaded', images, originalImageUrls });
  }

  function waitForCurrentImage() {
    if (!mainImage) return Promise.resolve();
    if (mainImage.complete && mainImage.naturalWidth > 0) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const done = () => {
        mainImage.removeEventListener('load', done);
        mainImage.removeEventListener('error', done);
        resolve();
      };
      mainImage.addEventListener('load', done);
      mainImage.addEventListener('error', done);
    });
  }

  function peekNextChannelSlug() {
    if (!remainingChannelSlugs.length) {
      refillChannelQueue();
    }
    return remainingChannelSlugs.find(
      slug => slug && slug !== currentChannelSlug && !excludedChannelSlugs.has(slug)
    ) || null;
  }

  function prefetchNextChannel() {
    prefetchPromise = (async () => {
      try {
        await ensureProfileChannelSlugs();
        const slug = peekNextChannelSlug();
        if (!slug) return;
        const result = await getChannelImages(slug);
        if (result.status === 'empty' || result.status === 'unreadable') {
          skippedChannelSlugs.add(slug);
          remainingChannelSlugs = remainingChannelSlugs.filter(item => item !== slug);
          const fallback = peekNextChannelSlug();
          if (fallback) {
            await getChannelImages(fallback);
          }
        }
      } catch (error) {
        console.error("Prefetch error:", error);
      }
    })();
    return prefetchPromise;
  }

  function shuffleArrays(array1, array2) {
    for (let i = array1.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array1[i], array1[j]] = [array1[j], array1[i]];
      [array2[i], array2[j]] = [array2[j], array2[i]];
    }
  }

  function initializeCursorImage() {
    if (!images.length) return;
    
    if (!mainImage) {
      mainImage = document.createElement('img');
      mainImage.classList.add('cursor-image');
      mainImage.style.position = 'absolute';
      mainImage.style.mask = 
        'linear-gradient(to right, transparent 0%, black 5%, black 95%, transparent 100%)';
      mainImage.style.webkitMask = 
        'linear-gradient(to right, 0%, black 5%, black 95%, transparent 100%)';
      mainImage.style.transition = 
        'transform 0.1s linear'; // Faster transition for responsiveness
      container.appendChild(mainImage);
    }

    mainImage.src = images[currentImageIndex];

    if (!isInitialized) {
      const initialX = container.clientWidth / 2 - mainImage.clientWidth / 2;
      const initialY = container.clientHeight / 2 - mainImage.clientHeight / 2;
      
      mainImage.style.transform = 
        `translate(${initialX}px, ${initialY}px) scale(0)`;
      requestAnimationFrame(() => {
        mainImage.style.transform = 
          `translate(${initialX}px, ${initialY}px) scale(1)`;
      });

      // Add event listeners
      container.addEventListener('mousemove', queueMove);
      container.addEventListener('touchstart', handleTouchStart, { passive: false });
      container.addEventListener('touchmove', queueMove, { passive: false });
      container.addEventListener('touchend', handleTouchEnd);
      // Add keyboard listeners for spacebar and 'F'
      document.addEventListener('keydown', handleKeydown);
      document.addEventListener('keyup', handleKeyup);
      isInitialized = true;

      lastPosition = { x: initialX, y: initialY };
      lastImageChangePosition = { x: initialX, y: initialY };
      cumulativeDistance = 0; // Initialize cumulative distance
    }
  }

  function cycleBackward() {
    if (!images.length) return;
    currentImageIndex = (currentImageIndex - 1 + images.length) % images.length; // Decrement with wrap-around
    mainImage.src = images[currentImageIndex];
  }

  async function downloadCurrentImage() {
    if (!images.length || currentImageIndex >= originalImageUrls.length) {
      alert('No image available to download.');
      return;
    }

    const url = originalImageUrls[currentImageIndex];
    try {
      // Fetch image as blob
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      const blob = await response.blob();

      // Extract filename from URL or use fallback
      const filename = url.split('/').pop().split('?')[0] || `image-${currentImageIndex}`;

      // Create object URL and trigger download
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      console.error('Download Error:', error);
      alert('Failed to download the image. Please try again.');
    }
  }

  function handleKeydown(event) {
    if (window.innerWidth < 768) return; // Restrict to desktop

    if (event.key === ' ') {
      event.preventDefault(); // Prevent scrolling
      downloadCurrentImage();
    } else if (event.key.toLowerCase() === 'f' && !isFCycling) {
      event.preventDefault(); // Prevent browser actions
      isFCycling = true;
      cycleBackward(); // Immediate cycle on press
      cycleInterval = setInterval(cycleBackward, CYCLE_INTERVAL); // Start cycling for hold
    }
  }

  function handleKeyup(event) {
    if (window.innerWidth < 768) return; // Restrict to desktop

    if (event.key.toLowerCase() === 'f') {
      isFCycling = false;
      clearInterval(cycleInterval); // Stop cycling
      cycleInterval = null;
    }
  }

  function createTrailElement(x, y) {
    if (trailCount >= MAX_TRAILS) return;
    trailCount++;

    const trail = document.createElement('img');
    trail.src = images[currentImageIndex];
    trail.classList.add('trail-element');
    trail.style.position = 'absolute';
    trail.style.transform = `translate(${x}px, ${y}px) scale(0)`;
    trail.style.opacity = '1';
    trail.style.transition = 
      'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease';
    
    trailContainer.appendChild(trail);
    
    setTimeout(() => {
      trail.style.transform = `translate(${x}px, ${y}px) scale(1)`;
    }, 50);
    
    setTimeout(() => {
      trail.style.opacity = '0';
      setTimeout(() => {
        trailContainer.removeChild(trail);
        trailCount--;
      }, 300);
    }, 500); // Total duration: 800ms
  }

  function queueMove(event) {
    event.preventDefault();
    pendingMove = event; // Store latest event
    if (!lastUpdateTime) {
      requestAnimationFrame(updatePosition);
    }
  }

  function updatePosition(timestamp) {
    if (!pendingMove) {
      lastUpdateTime = 0;
      return;
    }

    lastUpdateTime = timestamp;
    const event = pendingMove;
    pendingMove = null;

    const isTouch = event.type === 'touchmove';
    const clientX = isTouch ? event.touches[0].clientX : event.clientX;
    const clientY = isTouch ? event.touches[0].clientY : event.clientY;

    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const imageWidth = mainImage.clientWidth;
    const imageHeight = mainImage.clientHeight;
    const rect = container.getBoundingClientRect();
    
    const cursorX = clientX - rect.left - imageWidth / 2;
    const cursorY = clientY - rect.top - imageHeight / 2;
    
    const maxX = containerWidth - imageWidth;
    const maxY = containerHeight - imageHeight;
    const constrainedX = Math.max(0, Math.min(cursorX, maxX));
    const constrainedY = Math.max(0, Math.min(cursorY, maxY));

    // Update main image position immediately
    mainImage.style.transform = 
      `translate(${constrainedX}px, ${constrainedY}px) scale(1)`;

    // Calculate distance moved since last position
    const deltaDistance = Math.sqrt(
      Math.pow(constrainedX - lastPosition.x, 2) +
      Math.pow(constrainedY - lastPosition.y, 2)
    );
    cumulativeDistance += deltaDistance;

    if (cumulativeDistance >= IMAGE_CHANGE_DISTANCE) {
      currentImageIndex = (currentImageIndex + 1) % images.length; // Forward cycle
      mainImage.src = images[currentImageIndex];
      lastImageChangePosition = { x: constrainedX, y: constrainedY };
      cumulativeDistance = 0; // Reset cumulative distance
    }

    const currentTime = Date.now();
    if (currentTime - lastTrailTime >= TRAIL_DELAY) {
      createTrailElement(constrainedX, constrainedY);
      lastTrailTime = currentTime;
    }

    lastPosition = { x: constrainedX, y: constrainedY };

    // Schedule next update if more events are pending
    if (pendingMove) {
      requestAnimationFrame(updatePosition);
    } else {
      lastUpdateTime = 0;
    }
  }

  function handleTouchStart(event) {
    event.preventDefault();
    const touch = event.touches[0];
    queueMove({ type: 'touchmove', touches: [{ clientX: touch.clientX, clientY: touch.clientY }] });
  }

  function handleTouchEnd(event) {
    lastTrailTime = 0;
    pendingMove = null;
    lastUpdateTime = 0;
  }

  function resetChannelViewState() {
    currentImageIndex = 0;
    trailCount = 0;
    cumulativeDistance = 0; // Reset cumulative distance
    isFCycling = false; // Reset cycling state
    clearInterval(cycleInterval); // Stop any ongoing cycling
    cycleInterval = null;
    document.querySelectorAll('.trail-element').forEach(el => {
      trailContainer.removeChild(el);
    });
  }

  async function loadNextProfileChannel() {
    await ensureProfileChannelSlugs();

    const maxAttempts = Math.max(profileChannelSlugs.length, 1);
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (!remainingChannelSlugs.length) {
        refillChannelQueue();
      }
      if (!remainingChannelSlugs.length) {
        return false;
      }

      const slug = remainingChannelSlugs.shift();
      if (!slug || slug === currentChannelSlug || excludedChannelSlugs.has(slug)) {
        continue;
      }

      const result = await getChannelImages(slug);
      if (result.status === 'loaded') {
        applyChannelImages(slug, result);
        await waitForCurrentImage();
        return true;
      }

      if (result.status === 'empty' || result.status === 'unreadable') {
        skippedChannelSlugs.add(slug);
        remainingChannelSlugs = remainingChannelSlugs.filter(item => item !== slug);
      }
    }

    return false;
  }

  // Channel change handler
  changeChannelBtn.addEventListener('click', async () => {
    if (isChannelLoading) return;

    isChannelLoading = true;
    clearChannelConfirmation();
    resetChannelViewState();

    let loaded = false;
    try {
      loaded = await loadNextProfileChannel();
    } catch (error) {
      console.error("Channel list error:", error);
    } finally {
      isChannelLoading = false;
    }

    if (loaded) {
      showChannelConfirmation();
      prefetchNextChannel();
    }
  });

  if (document.fonts?.ready) {
    document.fonts.ready.then(measureButtonMetrics);
  } else {
    measureButtonMetrics();
  }

  // Initial load with default channel. Profile channels load in parallel and
  // are not required before the first image can appear.
  (async () => {
    isChannelLoading = true;
    const profileReady = ensureProfileChannelSlugs().catch(error => {
      console.error("Channel list error:", error);
    });

    try {
      const cached = readStoredChannel(DEFAULT_SLUG);
      if (cached) {
        applyChannelImages(DEFAULT_SLUG, cached);
      } else if (boot?.snapshotDisplay) {
        applyChannelImages(DEFAULT_SLUG, {
          status: 'loaded',
          images: [boot.snapshotDisplay],
          originalImageUrls: [boot.snapshotOriginal]
        });
      }

      const resultPromise = getChannelImages(DEFAULT_SLUG, {
        onPartial: partial => {
          if (partial.status === 'loaded' && currentChannelSlug === DEFAULT_SLUG) {
            applyChannelImages(DEFAULT_SLUG, partial, { keepVisible: Boolean(mainImage) });
          }
        }
      });
      await waitForCurrentImage();
      isChannelLoading = false;

      const result = await resultPromise;
      if (result.status === 'loaded' && currentChannelSlug === DEFAULT_SLUG) {
        applyChannelImages(DEFAULT_SLUG, result, { keepVisible: Boolean(mainImage) });
      }
    } finally {
      isChannelLoading = false;
    }

    try {
      await profileReady;
      prefetchNextChannel();
    } catch (error) {
      console.error("Channel list error:", error);
    }
  })();
});
