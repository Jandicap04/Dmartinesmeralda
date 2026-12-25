import { supabase } from "../../utils/supabase.js";

(() => {
  const categories = ["anillos", "collares", "aretes", "pulseras", "dijes", "accesorios"];
  const categoryLabels = {
    anillos: "Anillos",
    collares: "Collares",
    aretes: "Aretes",
    pulseras: "Pulseras",
    dijes: "Dijes",
    accesorios: "Accesorios"
  };
  const fallbackImage = "/logo2.png";
  const demoProducts = [
    {
      id: "demo-1", name: "Anillo Luz de Muzo", reference: "DM-001", category: "anillos",
      description: "Una esmeralda de verde profundo enmarcada por un diseño delicado que atrapa la luz a cada movimiento.",
      material: "Oro amarillo de 18k", gemstone_weight: 0.75, size: "Talla 7",
      price: 1850000, stock: 3, featured: true,
      images: [{ image_url: "https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    },
    {
      id: "demo-2", name: "Collar Jardín Secreto", reference: "DM-002", category: "collares",
      description: "Un punto de color y elegancia para llevar cerca del corazón. Su cadena fina acompaña la piedra con sutileza.",
      material: "Plata ley 925 bañada en oro", gemstone_weight: 0.42, size: "",
      price: 920000, stock: 4, featured: true,
      images: [{ image_url: "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    },
    {
      id: "demo-3", name: "Aretes Destello Andino", reference: "DM-003", category: "aretes",
      description: "Un par de esmeraldas luminosas con silueta clásica y cierre cómodo para celebrar cualquier ocasión.",
      material: "Oro amarillo de 18k", gemstone_weight: 0.60, size: "",
      price: 1460000, stock: 2, featured: true,
      images: [{ image_url: "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    },
    {
      id: "demo-4", name: "Pulsera Río Verde", reference: "DM-004", category: "pulseras",
      description: "Diseño delicado inspirado en los verdes paisajes colombianos, pensado para combinar y atesorar.",
      material: "Plata ley 925", gemstone_weight: 0.30, size: "Ajustable",
      price: 680000, stock: 5, featured: false,
      images: [{ image_url: "https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    },
    {
      id: "demo-5", name: "Dije Hoja Esmeralda", reference: "DM-005", category: "dijes",
      description: "Un pequeño homenaje a la naturaleza, terminado a mano y listo para acompañar tu cadena favorita.",
      material: "Oro amarillo de 18k", gemstone_weight: 0.25, size: "",
      price: 740000, stock: 0, featured: false,
      images: [{ image_url: "https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    },
    {
      id: "demo-6", name: "Estuche Guardajoyas", reference: "DM-006", category: "accesorios",
      description: "Un estuche suave y práctico para cuidar tus piezas favoritas en casa o llevarlas contigo.",
      material: "Exterior textil y forro aterciopelado", gemstone_weight: null, size: "",
      price: 165000, stock: 7, featured: false,
      images: [{ image_url: "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=900&q=82", display_order: 0, is_primary: true }]
    }
  ];
  let client;
  let products = [];
  let storeCategories = [];
  let settings = {};
  let activeCategory = "todos";
  let toastTimer;

  const byId = (id) => document.getElementById(id);
  const safeImage = (url) => {
    if (typeof url !== "string") return fallbackImage;
    try {
      const parsed = new URL(url, window.location.origin);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : fallbackImage;
    } catch {
      return fallbackImage;
    }
  };
  const formatPrice = (value) => new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const showToast = (message) => {
    const toast = byId("store-toast");
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3600);
  };

  function setHeroTitle(value) {
    const title = byId("hero-title");
    const lines = String(value || "").split("\n");
    title.replaceChildren(document.createTextNode(lines[0]));
    if (lines.length > 1) {
      title.append(document.createElement("br"));
      const emphasis = document.createElement("em");
      emphasis.textContent = lines.slice(1).join(" ");
      title.append(emphasis);
    }
  }

  function updateContact() {
    const phone = String(settings.phone || "").trim();
    const whatsapp = String(settings.whatsapp || "").replace(/\D/g, "");
    const email = String(settings.email || "").trim();
    const instagram = validSocialUrl(settings.instagram);
    const facebook = validSocialUrl(settings.facebook);
    const phoneLink = byId("footer-phone");
    phoneLink.textContent = phone || "Escríbenos por WhatsApp";
    phoneLink.href = whatsapp ? `https://wa.me/${whatsapp}` : "#contacto";
    const emailLink = byId("footer-email");
    emailLink.textContent = email || "Correo electrónico";
    emailLink.href = email ? `mailto:${email}` : "#contacto";
    setSocialLink(byId("footer-instagram"), instagram, "Instagram ↗");
    setSocialLink(byId("footer-facebook"), facebook, "Facebook ↗");
  }

  function setTheme(theme) {
    const selectedTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = selectedTheme;
    const logo = selectedTheme === "dark" ? "logo1.png" : "logo2.png";
    document.querySelectorAll("[data-brand-logo]").forEach((image) => {
      image.src = `/${logo}`;
    });
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) favicon.href = `/${logo}`;
  }

  function validSocialUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function setSocialLink(link, url, label) {
    link.textContent = label;
    link.href = url || "#contacto";
    link.hidden = !url;
  }

  function updateCategoryFilters(categories) {
    const filters = byId("category-filters");
    filters.replaceChildren();
    const all = document.createElement("button");
    all.type = "button";
    all.className = "filter-button";
    all.dataset.category = "todos";
    all.textContent = "Todo";
    all.setAttribute("aria-pressed", "false");
    filters.append(all);
    categories.forEach((category) => {
      categoryLabels[category.slug] = category.name;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter-button";
      button.dataset.category = category.slug;
      button.textContent = category.name;
      button.setAttribute("aria-pressed", "false");
      filters.append(button);
    });
    activeCategory = "todos";
    all.classList.add("active");
    all.setAttribute("aria-pressed", "true");
  }

  async function loadStore() {
    const [productResult, imageResult, categoryResult, settingResult] = await Promise.all([
      client.from("products")
        .select("id, name, slug, sku, category_id, description, price, stock, image_url, is_featured, is_active, material, gemstone_weight, size, created_at")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      client.from("product_images")
        .select("id, product_id, image_url, storage_path, display_order, is_primary")
        .order("display_order", { ascending: true }),
      client.from("categories")
        .select("id, name, slug, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      client.from("jewelry_store_settings").select("value").eq("key", "storefront").maybeSingle()
    ]);
    if (productResult.error) throw productResult.error;
    if (imageResult.error) throw imageResult.error;
    if (categoryResult.error) throw categoryResult.error;
    if (settingResult.error) throw settingResult.error;
    storeCategories = categoryResult.data || [];
    updateCategoryFilters(storeCategories);
    const categoryById = new Map(storeCategories.map((category) => [String(category.id), category]));
    products = (productResult.data || []).map((row) => {
      const category = categoryById.get(String(row.category_id));
      const images = (imageResult.data || []).filter((image) => String(image.product_id) === String(row.id));
      if (!images.length && row.image_url) {
        images.push({ image_url: row.image_url, display_order: 0, is_primary: true });
      }
      return {
      ...row,
      reference: row.sku || `DM-${row.id}`,
      category: category?.slug || "accesorios",
      category_name: category?.name || "Accesorios",
      featured: row.is_featured,
      visible: row.is_active,
      images: images.sort((a, b) =>
        Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
      )
      };
    });
    settings = settingResult.data?.value || {};
    setTheme(settings.theme);
    byId("connection-notice").hidden = true;
    setHeroTitle(settings.hero_title || "Una joya única,\ncomo tu historia.");
    byId("hero-description").textContent = settings.hero_description || "Esmeraldas colombianas y diseño atemporal. Piezas especiales para celebrar eso que te hace irrepetible.";
    updateContact();
    renderFeatured();
    renderCatalog();
  }

  function makeProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Ver ${product.name}, ${formatPrice(product.price)}`);
    const visual = document.createElement("div");
    visual.className = "product-visual";
    const image = document.createElement("img");
    image.src = safeImage(product.images[0]?.image_url);
    image.alt = product.name;
    image.loading = "lazy";
    image.decoding = "async";
    image.onerror = () => { image.onerror = null; image.src = fallbackImage; };
    visual.append(image);
    const badge = document.createElement("span");
    badge.className = `product-label${product.stock === 0 ? " sold-out" : ""}`;
    badge.textContent = product.stock === 0 ? "Agotado" : product.featured ? "Destacado" : "Pieza única";
    visual.append(badge);
    const info = document.createElement("div");
    info.className = "product-info";
    const category = document.createElement("p");
    category.className = "product-category";
    category.textContent = product.category_name || categoryLabels[product.category] || product.category;
    const name = document.createElement("h3");
    name.textContent = product.name;
    const meta = document.createElement("div");
    meta.className = "product-meta";
    const price = document.createElement("span");
    price.className = "product-price";
    price.textContent = formatPrice(product.price);
    const stock = document.createElement("span");
    stock.className = "product-stock";
    stock.textContent = product.stock === 0 ? "Sin unidades" : `${product.stock} ${product.stock === 1 ? "unidad" : "unidades"}`;
    meta.append(price, stock);
    info.append(category, name, meta);
    card.append(visual, info);
    card.addEventListener("click", () => openProduct(product));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openProduct(product);
      }
    });
    return card;
  }

  function renderFeatured() {
    const grid = byId("featured-products");
    const featured = products.filter((product) => product.featured);
    grid.replaceChildren();
    if (!featured.length) {
      grid.innerHTML = '<p class="empty-message">Pronto encontrarás aquí nuestras piezas favoritas. <a href="/admin">Ingresa al panel</a> para elegir tus destacados.</p>';
      return;
    }
    featured.slice(0, 3).forEach((product) => grid.append(makeProductCard(product)));
  }

  function renderCatalog() {
    const grid = byId("all-products");
    const query = byId("product-search").value.trim().toLocaleLowerCase("es");
    const visibleProducts = products.filter((product) => {
      const matchesCategory = activeCategory === "todos" || product.category === activeCategory;
      const haystack = `${product.name} ${product.reference} ${product.description || ""} ${product.category_name || product.category}`.toLocaleLowerCase("es");
      return matchesCategory && haystack.includes(query);
    });
    grid.replaceChildren();
    byId("results-count").textContent = `${visibleProducts.length} ${visibleProducts.length === 1 ? "pieza disponible" : "piezas disponibles"}`;
    if (!visibleProducts.length) {
      const message = document.createElement("p");
      message.className = "empty-message";
      message.textContent = products.length ? "No encontramos piezas con esos filtros. Prueba otra búsqueda." : "Todavía no hay productos publicados. Estamos preparando la colección.";
      grid.append(message);
      return;
    }
    visibleProducts.forEach((product) => grid.append(makeProductCard(product)));
  }

  function openProduct(product) {
    const dialog = byId("product-dialog");
    const detail = byId("product-detail");
    const images = product.images.length ? product.images : [{ image_url: fallbackImage }];
    let imageIndex = 0;
    const whatsappNumber = String(settings.whatsapp || "").replace(/\D/g, "");
    detail.replaceChildren();
    const layout = document.createElement("div");
    layout.className = "detail-layout";
    const gallery = document.createElement("div");
    gallery.className = "detail-gallery";
    const image = document.createElement("img");
    image.className = "detail-main-image";
    image.alt = product.name;
    image.src = safeImage(images[0].image_url);
    image.onerror = () => { image.onerror = null; image.src = fallbackImage; };
    gallery.append(image);
    if (images.length > 1) {
      const prev = document.createElement("button");
      prev.type = "button";
      prev.className = "gallery-control gallery-prev";
      prev.setAttribute("aria-label", "Foto anterior");
      prev.textContent = "←";
      const next = document.createElement("button");
      next.type = "button";
      next.className = "gallery-control gallery-next";
      next.setAttribute("aria-label", "Foto siguiente");
      next.textContent = "→";
      const counter = document.createElement("span");
      counter.className = "gallery-counter";
      const updateGallery = (direction) => {
        imageIndex = (imageIndex + direction + images.length) % images.length;
        image.src = safeImage(images[imageIndex].image_url);
        counter.textContent = `${imageIndex + 1} / ${images.length}`;
      };
      prev.addEventListener("click", () => updateGallery(-1));
      next.addEventListener("click", () => updateGallery(1));
      counter.textContent = `1 / ${images.length}`;
      gallery.append(prev, next, counter);
    }
    const copy = document.createElement("div");
    copy.className = "detail-copy";
    const category = document.createElement("p");
    category.className = "product-category";
    category.textContent = product.category_name || categoryLabels[product.category] || product.category;
    const name = document.createElement("h2");
    name.id = "detail-name";
    name.textContent = product.name;
    const reference = document.createElement("span");
    reference.className = "detail-reference";
    reference.textContent = `REF. ${product.reference}`;
    const price = document.createElement("p");
    price.className = "detail-price";
    price.textContent = formatPrice(product.price);
    const description = document.createElement("p");
    description.className = "detail-description";
    description.textContent = product.description || "Una pieza especial de D’Martínez Esmeraldas.";
    const specs = document.createElement("dl");
    specs.className = "detail-specs";
    const addSpec = (label, value) => {
      if (value === null || value === undefined || String(value).trim() === "") return;
      const row = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = label;
      const data = document.createElement("dd");
      data.textContent = value;
      row.append(term, data);
      specs.append(row);
    };
    addSpec("Material", product.material);
    addSpec("Esmeralda", product.gemstone_weight ? `${product.gemstone_weight} ct` : "");
    addSpec("Talla", product.size);
    addSpec("Disponibilidad", product.stock === 0 ? "Agotado" : `${product.stock} ${product.stock === 1 ? "unidad" : "unidades"}`);
    const button = document.createElement("a");
    button.className = "button whatsapp-button";
    button.textContent = product.stock === 0 ? "Agotado" : "Comprar por WhatsApp";
    button.setAttribute("aria-label", button.textContent);
    if (product.stock === 0 || !whatsappNumber) {
      button.setAttribute("aria-disabled", "true");
      button.addEventListener("click", (event) => event.preventDefault());
      if (!whatsappNumber && product.stock > 0) {
        button.textContent = "WhatsApp por configurar";
        button.title = "Contacta con la tienda para finalizar tu compra.";
      }
    } else {
      const text = `Hola, quiero comprar ${product.name}, referencia ${product.reference}. ¿Me compartes más información?`;
      button.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
      button.target = "_blank";
      button.rel = "noopener noreferrer";
    }
    copy.append(category, name, reference, price, description, specs, button);
    layout.append(gallery, copy);
    detail.append(layout);
    dialog.showModal();
  }

  function showSetupMessage(message) {
    ["featured-products", "all-products"].forEach((id) => {
      const target = byId(id);
      target.replaceChildren();
      const notice = document.createElement("p");
      notice.className = "empty-message";
      notice.textContent = message;
      target.append(notice);
    });
    byId("results-count").textContent = "";
  }

  function init() {
    byId("current-year").textContent = new Date().getFullYear();
    byId("product-search").addEventListener("input", renderCatalog);
    byId("category-filters").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-category]");
      if (!button) return;
      activeCategory = button.dataset.category;
      byId("category-filters").querySelectorAll("button").forEach((filter) => {
        const selected = filter === button;
        filter.classList.toggle("active", selected);
        filter.setAttribute("aria-pressed", String(selected));
      });
      renderCatalog();
    });
    byId("product-dialog").querySelector(".dialog-close").addEventListener("click", () => byId("product-dialog").close());
    byId("product-dialog").addEventListener("click", (event) => {
      if (event.target === byId("product-dialog")) byId("product-dialog").close();
    });
    if (!supabase) {
      products = demoProducts;
      settings = { theme: "light" };
      setTheme(settings.theme);
      byId("connection-notice").hidden = false;
      renderFeatured();
      renderCatalog();
      return;
    }
    client = supabase;
    loadStore().catch((error) => {
      console.error("No fue posible cargar la tienda:", error);
      showSetupMessage("No pudimos cargar la colección. Revisa la configuración de Supabase y vuelve a intentarlo.");
      showToast("Error al cargar los productos. Revisa la conexión.");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
