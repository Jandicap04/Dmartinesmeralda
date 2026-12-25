import { supabase } from "../../utils/supabase.js";

(() => {
  const storageBucket = "jewelry-product-images";
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  const maxImageSize = 8 * 1024 * 1024;
  const maxProductPhotos = 8;
  const byId = (id) => document.getElementById(id);
  let client;
  let products = [];
  let categories = [];
  let currentSettings = {};
  let editorPhotos = [];
  let removedPhotoIds = [];
  let toastTimer;

  const formatPrice = (value) => new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

  function showToast(message) {
    const toast = byId("admin-toast");
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 4200);
  }

  function showLoginError(message) {
    byId("login-error").textContent = message;
  }

  function visibleView(name) {
    byId("login-view").hidden = name !== "login";
    byId("dashboard-view").hidden = name !== "dashboard";
    byId("setup-notice").hidden = name !== "setup";
  }

  function setBusy(button, busy, busyLabel) {
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = busyLabel;
    } else if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
      delete button.dataset.originalText;
    }
    button.disabled = busy;
  }

  async function checkAdmin(session) {
    if (!session) {
      visibleView("login");
      return;
    }
    try {
      const { data, error } = await client.rpc("jewelry_is_store_admin");
      if (error) throw error;
      if (data !== true) {
        await client.auth.signOut();
        visibleView("login");
        showLoginError("Esta cuenta no tiene permisos de administración.");
        return;
      }
      visibleView("dashboard");
      showLoginError("");
      try {
        await loadDashboard();
      } catch (error) {
        console.error("No fue posible cargar los datos del panel:", error);
        showToast("No pudimos cargar el panel. Revisa la conexión e inténtalo de nuevo.");
      }
    } catch (error) {
      console.error("No fue posible validar los permisos:", error);
      await client.auth.signOut();
      visibleView("login");
      showLoginError("No fue posible verificar el acceso. Revisa la conexión e inténtalo de nuevo.");
    }
  }

  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    showLoginError("");
    setBusy(submit, true, "Verificando…");
    try {
      const { error } = await client.auth.signInWithPassword({
        email: byId("login-email").value.trim(),
        password: byId("login-password").value
      });
      if (error) throw error;
      form.reset();
    } catch (error) {
      console.error("Error de autenticación:", error);
      showLoginError("No pudimos iniciar sesión. Revisa el correo y la contraseña e inténtalo otra vez.");
    } finally {
      setBusy(submit, false);
    }
  }

  async function loadDashboard() {
    const [productResult, imageResult, categoryResult, settingsResult] = await Promise.all([
      client.from("products")
        .select("id, name, slug, sku, category_id, description, price, stock, image_url, is_featured, is_active, material, gemstone_weight, size, created_at")
        .order("created_at", { ascending: false }),
      client.from("product_images")
        .select("id, product_id, image_url, storage_path, display_order, is_primary")
        .order("display_order", { ascending: true }),
      client.from("categories")
        .select("id, name, slug, sort_order, is_active")
        .order("sort_order", { ascending: true }),
      client.from("jewelry_store_settings").select("value").eq("key", "storefront").maybeSingle()
    ]);
    if (productResult.error) throw productResult.error;
    if (imageResult.error) throw imageResult.error;
    if (categoryResult.error) throw categoryResult.error;
    if (settingsResult.error) throw settingsResult.error;
    categories = categoryResult.data || [];
    const categoryById = new Map(categories.map((category) => [String(category.id), category]));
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
    currentSettings = settingsResult.data?.value || {};
    populateCategoryOptions();
    renderInventory();
    renderStats();
    populateSettings();
  }

  function renderStats() {
    const stats = [
      { label: "Productos", value: products.length, className: "" },
      { label: "Unidades disponibles", value: products.reduce((sum, product) => sum + product.stock, 0), className: "" },
      { label: "Pocas unidades · 1 a 3", value: products.filter((product) => product.stock > 0 && product.stock <= 3).length, className: "warning" },
      { label: "Agotados", value: products.filter((product) => product.stock === 0).length, className: "danger" }
    ];
    const grid = byId("inventory-stats");
    grid.replaceChildren();
    stats.forEach((stat) => {
      const card = document.createElement("div");
      card.className = `stat-card ${stat.className}`;
      const label = document.createElement("span");
      label.textContent = stat.label;
      const value = document.createElement("strong");
      value.textContent = stat.value;
      card.append(label, value);
      grid.append(card);
    });
  }

  function populateCategoryOptions(selected = "") {
    const select = byId("product-form").elements.category;
    select.replaceChildren();
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category.slug;
      option.textContent = category.name;
      select.append(option);
    });
    if (selected) select.value = selected;
  }

  function slugify(value) {
    return value.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function renderInventory() {
    const list = byId("inventory-list");
    list.replaceChildren();
    if (!products.length) {
      const message = document.createElement("p");
      message.className = "loading-message";
      message.textContent = "Aún no hay productos. Agrega la primera pieza de la colección.";
      list.append(message);
      return;
    }
    products.forEach((product) => {
      const row = document.createElement("article");
      row.className = "inventory-row";
      const image = document.createElement("img");
      image.className = "inventory-thumb";
      image.alt = "";
      image.loading = "lazy";
      image.src = safeImage(product.images[0]?.image_url);
      image.onerror = () => { image.onerror = null; image.src = "/logo2.png"; };
      const name = document.createElement("div");
      name.className = "inventory-name";
      const title = document.createElement("strong");
      title.textContent = product.name;
      const reference = document.createElement("span");
      reference.textContent = `${product.reference} · ${product.visible ? "Visible" : "Oculto"}${product.featured ? " · Destacado" : ""}`;
      name.append(title, reference);
      const stock = document.createElement("span");
      stock.className = `inventory-stock${product.stock === 0 ? " zero" : product.stock <= 3 ? " low" : ""}`;
      stock.textContent = product.stock === 0 ? "Agotado" : `${product.stock} uds.`;
      const price = document.createElement("span");
      price.className = "inventory-price";
      price.textContent = formatPrice(product.price);
      const actions = document.createElement("div");
      actions.className = "row-actions";
      actions.append(
        makeAction("Editar", "edit"),
        makeAction("Registrar venta", "sale", product.stock === 0),
        makeAction(product.visible ? "Ocultar" : "Mostrar", "visibility"),
        makeAction("Eliminar", "delete")
      );
      actions.addEventListener("click", (event) => handleProductAction(event, product));
      row.append(image, name, stock, price, actions);
      list.append(row);
    });
  }

  function makeAction(label, action, disabled = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action;
    button.textContent = label;
    button.disabled = disabled;
    return button;
  }

  async function handleProductAction(event, product) {
    const action = event.target.closest("button[data-action]")?.dataset.action;
    if (!action) return;
    if (action === "edit") openEditor(product);
    if (action === "sale") await recordSale(product);
    if (action === "visibility") await toggleVisibility(product);
    if (action === "delete") await deleteProduct(product);
  }

  async function recordSale(product) {
    const input = window.prompt(`¿Cuántas unidades de ${product.name} se vendieron?`, "1");
    if (input === null) return;
    const quantity = Number(input);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      showToast("Escribe una cantidad entera mayor que cero.");
      return;
    }
    try {
      const { error } = await client.rpc("jewelry_record_sale", {
        p_product_id: Number(product.id),
        p_quantity: quantity
      });
      if (error) throw error;
      await loadDashboard();
      showToast(`Venta registrada. Inventario actualizado para ${product.reference}.`);
    } catch (error) {
      console.error("No fue posible registrar la venta:", error);
      showToast(error.message?.includes("suficientes unidades")
        ? "No hay suficientes unidades. Actualiza el inventario e inténtalo de nuevo."
        : "No pudimos registrar la venta. Revisa el inventario e inténtalo de nuevo.");
    }
  }

  async function toggleVisibility(product) {
    try {
      const { error } = await client.from("products")
        .update({ is_active: !product.visible })
        .eq("id", product.id);
      if (error) throw error;
      await loadDashboard();
      showToast(product.visible ? "Producto oculto de la tienda." : "Producto visible en la tienda.");
    } catch (error) {
      console.error("No fue posible actualizar el producto:", error);
      showToast("No pudimos cambiar la visibilidad del producto.");
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`¿Eliminar "${product.name}" (${product.reference})? Esta acción no se puede deshacer.`)) return;
    try {
      const { error } = await client.from("products").delete().eq("id", product.id);
      if (error) throw error;
      const paths = product.images.map((image) => image.storage_path).filter(Boolean);
      if (paths.length) {
        const { error: storageError } = await client.storage.from(storageBucket).remove(paths);
        if (storageError) {
          console.error("No se pudieron borrar todas las fotos:", storageError);
          showToast("Producto eliminado. Algunas fotos quedaron en el almacenamiento.");
        } else {
          showToast("Producto eliminado.");
        }
      } else {
        showToast("Producto eliminado.");
      }
      await loadDashboard();
    } catch (error) {
      console.error("No fue posible eliminar el producto:", error);
      showToast("No pudimos eliminar el producto. Inténtalo de nuevo.");
    }
  }

  function openEditor(product = null) {
    const form = byId("product-form");
    form.reset();
    form.elements.id.value = product?.id || "";
    form.elements.name.value = product?.name || "";
    form.elements.reference.value = product?.reference || "";
    populateCategoryOptions(product?.category || categories[0]?.slug || "");
    form.elements.category.value = product?.category || categories[0]?.slug || "";
    form.elements.description.value = product?.description || "";
    form.elements.material.value = product?.material || "";
    form.elements.gemstone_weight.value = product?.gemstone_weight ?? "";
    form.elements.size.value = product?.size || "";
    form.elements.price.value = product?.price ?? "";
    form.elements.stock.value = product?.stock ?? 1;
    form.elements.featured.checked = Boolean(product?.featured);
    form.elements.visible.checked = product ? Boolean(product.visible) : true;
    byId("editor-title").textContent = product ? "Editar producto" : "Nuevo producto";
    byId("product-feedback").textContent = "";
    byId("photo-upload").value = "";
    removedPhotoIds = [];
    editorPhotos = (product?.images || []).map((image) => ({
      id: image.id,
      image_url: image.image_url,
      storage_path: image.storage_path,
      file: null,
      preview: null,
      primary: Boolean(image.is_primary)
    }));
    ensurePrimaryPhoto();
    renderPhotoList();
    byId("product-editor").showModal();
  }

  function ensurePrimaryPhoto() {
    if (editorPhotos.length && !editorPhotos.some((photo) => photo.primary)) {
      editorPhotos[0].primary = true;
    }
    let primarySelected = false;
    editorPhotos.forEach((photo) => {
      if (photo.primary && !primarySelected) primarySelected = true;
      else photo.primary = false;
    });
  }

  async function optimizeImage(file) {
    if (!("createImageBitmap" in window)) {
      throw new Error("Este navegador no permite optimizar imágenes. Prueba con una versión reciente.");
    }
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      throw new Error("No fue posible preparar esta imagen.");
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!blob) throw new Error("No fue posible comprimir esta imagen.");
    const stem = file.name.replace(/\.[^.]+$/, "") || "foto";
    return new File([blob], `${stem}.webp`, { type: "image/webp", lastModified: Date.now() });
  }

  async function addSelectedPhotos(files) {
    const selected = Array.from(files);
    if (editorPhotos.length + selected.length > maxProductPhotos) {
      showToast(`Cada producto admite hasta ${maxProductPhotos} fotos.`);
      byId("photo-upload").value = "";
      return;
    }
    for (const file of selected) {
      if (!allowedTypes.has(file.type)) {
        showToast("Usa fotos JPG, PNG o WebP.");
        continue;
      }
      if (file.size > maxImageSize) {
        showToast(`La foto "${file.name}" supera el límite de 8 MB.`);
        continue;
      }
      try {
        const optimized = await optimizeImage(file);
        if (optimized.size > maxImageSize) {
          showToast(`La foto optimizada "${file.name}" supera el límite de 8 MB.`);
          continue;
        }
        editorPhotos.push({
          id: null,
          image_url: "",
          storage_path: null,
          file: optimized,
          preview: URL.createObjectURL(optimized),
          primary: editorPhotos.length === 0
        });
      } catch (error) {
        console.error("No fue posible preparar una imagen:", error);
        showToast(error.message || `No fue posible preparar "${file.name}".`);
      }
    }
    ensurePrimaryPhoto();
    renderPhotoList();
    byId("photo-upload").value = "";
  }

  function renderPhotoList() {
    const list = byId("photo-list");
    list.replaceChildren();
    editorPhotos.forEach((photo, index) => {
      const row = document.createElement("div");
      row.className = "photo-row";
      const image = document.createElement("img");
      image.alt = "";
      image.src = photo.preview || safeImage(photo.image_url);
      const fileName = document.createElement("span");
      fileName.textContent = photo.file?.name || `Foto ${index + 1}`;
      const badge = document.createElement("span");
      badge.className = "primary-label";
      badge.textContent = photo.primary ? "Principal" : "";
      row.append(image, fileName, badge);
      row.append(makePhotoAction("↑", "up", index === 0), makePhotoAction("↓", "down", index === editorPhotos.length - 1));
      if (!photo.primary) row.append(makePhotoAction("Elegir principal", "primary"));
      row.append(makePhotoAction("Quitar", "remove"));
      row.querySelectorAll("button").forEach((button) => {
        button.dataset.index = String(index);
      });
      list.append(row);
    });
  }

  function makePhotoAction(label, action, disabled = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action;
    button.textContent = label;
    button.disabled = disabled;
    return button;
  }

  function handlePhotoAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const action = button.dataset.action;
    if (action === "up" || action === "down") {
      const offset = action === "up" ? -1 : 1;
      const [photo] = editorPhotos.splice(index, 1);
      editorPhotos.splice(index + offset, 0, photo);
    } else if (action === "primary") {
      editorPhotos.forEach((photo, photoIndex) => { photo.primary = photoIndex === index; });
    } else if (action === "remove") {
      const [photo] = editorPhotos.splice(index, 1);
      if (photo.id) removedPhotoIds.push(photo.id);
      if (photo.preview) URL.revokeObjectURL(photo.preview);
      ensurePrimaryPhoto();
    }
    renderPhotoList();
  }

  async function uploadNewPhotos(productId) {
    for (const photo of editorPhotos) {
      if (!photo.file) continue;
      const safeName = photo.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${productId}/${crypto.randomUUID()}-${safeName}`;
      const { data, error } = await client.storage.from(storageBucket).upload(path, photo.file, {
        cacheControl: "31536000",
        contentType: photo.file.type,
        upsert: false
      });
      if (error) throw error;
      photo.storage_path = data.path;
      photo.image_url = client.storage.from(storageBucket).getPublicUrl(data.path).data.publicUrl;
      photo.file = null;
      photo.id = null;
    }
  }

  async function saveProduct(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    const feedback = byId("product-feedback");
    feedback.textContent = "";
    setBusy(submit, true, "Guardando…");
    let savedProduct = false;
    let savedPhotos = false;
    try {
      ensurePrimaryPhoto();
      const data = new FormData(form);
      const category = categories.find((item) => item.slug === String(data.get("category")));
      if (!category) throw new Error("Selecciona una categoría válida.");
      const reference = String(data.get("reference")).trim();
      const existingProduct = products.find((product) => String(product.id) === String(form.elements.id.value));
      const payload = {
        name: String(data.get("name")).trim(),
        slug: existingProduct?.slug || `${slugify(String(data.get("name")))}-${slugify(reference)}`,
        sku: reference,
        category_id: Number(category.id),
        description: String(data.get("description") || "").trim(),
        material: String(data.get("material") || "").trim(),
        gemstone_weight: data.get("gemstone_weight") ? Number(data.get("gemstone_weight")) : null,
        size: String(data.get("size") || "").trim(),
        price: Number(data.get("price")),
        stock: Number(data.get("stock")),
        is_featured: form.elements.featured.checked,
        is_active: form.elements.visible.checked,
        image_url: existingProduct?.image_url || "/logo2.png"
      };
      if (!Number.isSafeInteger(payload.price) || payload.price < 0 ||
          !Number.isSafeInteger(payload.stock) || payload.stock < 0) {
        throw new Error("El precio y las unidades deben ser números enteros no negativos.");
      }
      let productId = form.elements.id.value;
      if (productId) {
        const { error } = await client.from("products").update(payload).eq("id", productId);
        if (error) throw error;
      } else {
        const { data: created, error } = await client.from("products").insert(payload).select("id").single();
        if (error) throw error;
        productId = created.id;
      }
      savedProduct = true;
      form.elements.id.value = productId;
      await uploadNewPhotos(productId);
      if (removedPhotoIds.length) {
        const { error } = await client.from("product_images").delete().in("id", removedPhotoIds);
        if (error) throw error;
      }
      const imageRows = editorPhotos.map((photo, index) => {
        photo.id ||= crypto.randomUUID();
        return {
          id: photo.id,
          product_id: productId,
          image_url: photo.image_url,
          storage_path: photo.storage_path,
          display_order: index,
          is_primary: photo.primary
        };
      });
      if (imageRows.length) {
        const { error } = await client.from("product_images").upsert(imageRows);
        if (error) throw error;
      }
      const primaryImage = editorPhotos.find((photo) => photo.primary)?.image_url || "/logo2.png";
      const { error: primaryError } = await client.from("products")
        .update({ image_url: primaryImage })
        .eq("id", productId);
      if (primaryError) throw primaryError;
      savedPhotos = true;
      const removedPaths = products.find((product) => product.id === productId)?.images
        .filter((image) => removedPhotoIds.includes(image.id))
        .map((image) => image.storage_path)
        .filter(Boolean) || [];
      if (removedPaths.length) {
        const { error } = await client.storage.from(storageBucket).remove(removedPaths);
        if (error) {
          console.error("No se pudieron borrar algunas fotos:", error);
          showToast("Producto guardado; algunas fotos eliminadas quedaron en almacenamiento.");
        }
      }
      byId("product-editor").close();
      editorPhotos.forEach((photo) => { if (photo.preview) URL.revokeObjectURL(photo.preview); });
      editorPhotos = [];
      try {
        await loadDashboard();
      } catch (error) {
        console.error("El producto se guardó, pero no se pudo actualizar el panel:", error);
        showToast("Producto guardado. No pudimos actualizar el panel; recarga la página.");
        return;
      }
      if (!removedPaths.length) showToast("Producto guardado correctamente.");
    } catch (error) {
      console.error("No fue posible guardar el producto:", error);
      feedback.textContent = savedProduct
        ? savedPhotos
          ? "El producto se guardó, pero el panel no pudo actualizarse. Recarga la página."
          : "El producto se guardó, pero hubo un problema con las fotos. Revisa la conexión e inténtalo de nuevo."
        : error.message?.includes("duplicate key")
          ? "Esa referencia ya está en uso. Elige otra para este producto."
          : "No pudimos guardar el producto. Revisa los campos y la conexión e inténtalo de nuevo.";
      if (error.message && !savedProduct) console.error("Detalle del error al guardar:", error.message);
    } finally {
      setBusy(submit, false);
    }
  }

  function populateSettings() {
    const form = byId("settings-form");
    for (const field of form.elements) {
      if (field.name && Object.hasOwn(currentSettings, field.name)) {
        field.value = currentSettings[field.name] ?? "";
      }
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    const values = Object.fromEntries(new FormData(form));
    const whatsapp = String(values.whatsapp || "").replace(/\D/g, "");
    if (whatsapp && !/^\d{10,15}$/.test(whatsapp)) {
      showToast("Escribe WhatsApp con código de país, solo dígitos (10 a 15 números).");
      return;
    }
    for (const field of ["instagram", "facebook"]) {
      const value = String(values[field] || "").trim();
      if (value) {
        try {
          if (new URL(value).protocol !== "https:") throw new Error("invalid protocol");
        } catch {
          showToast("Las redes sociales deben tener una URL segura que comience con https://.");
          return;
        }
      }
    }
    values.whatsapp = whatsapp;
    setBusy(submit, true, "Guardando…");
    try {
      const { error } = await client.from("jewelry_store_settings").upsert({
        key: "storefront",
        value: values
      }, { onConflict: "key" });
      if (error) throw error;
      currentSettings = values;
      showToast("Información de la tienda guardada.");
    } catch (error) {
      console.error("No fue posible guardar la configuración:", error);
      showToast("No pudimos guardar los datos. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setBusy(submit, false);
    }
  }

  function initTabs() {
    document.querySelector(".dashboard-tabs").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-tab]");
      if (!button) return;
      document.querySelectorAll(".tab-button").forEach((tab) => {
        const selected = tab === button;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
      });
      byId("inventory-panel").hidden = button.dataset.tab !== "inventory";
      byId("settings-panel").hidden = button.dataset.tab !== "settings";
    });
  }

  function safeImage(url) {
    if (typeof url !== "string") return "/logo2.png";
    try {
      const parsed = new URL(url, window.location.origin);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "/logo2.png";
    } catch {
      return "/logo2.png";
    }
  }

  function init() {
    initTabs();
    if (!supabase) {
      visibleView("setup");
      return;
    }
    client = supabase;
    byId("login-form").addEventListener("submit", login);
    byId("logout-button").addEventListener("click", async () => {
      const { error } = await client.auth.signOut();
      if (error) {
        console.error("No fue posible cerrar sesión:", error);
        showToast("No se pudo cerrar sesión. Inténtalo de nuevo.");
        return;
      }
      products = [];
      visibleView("login");
      showLoginError("");
    });
    byId("new-product-button").addEventListener("click", () => openEditor());
    byId("product-form").addEventListener("submit", saveProduct);
    byId("photo-upload").addEventListener("change", async (event) => addSelectedPhotos(event.target.files));
    byId("photo-list").addEventListener("click", handlePhotoAction);
    byId("close-editor").addEventListener("click", () => byId("product-editor").close());
    byId("cancel-editor").addEventListener("click", () => byId("product-editor").close());
    byId("product-editor").addEventListener("close", () => {
      editorPhotos.forEach((photo) => { if (photo.preview) URL.revokeObjectURL(photo.preview); });
      editorPhotos = [];
      removedPhotoIds = [];
    });
    byId("settings-form").addEventListener("submit", saveSettings);
    client.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => checkAdmin(session), 0);
    });
    client.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return checkAdmin(data.session);
    }).catch((error) => {
      console.error("No fue posible recuperar la sesión:", error);
      visibleView("login");
      showLoginError("No fue posible comprobar la sesión. Vuelve a iniciar sesión.");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
