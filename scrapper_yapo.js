const puppeteer = require('puppeteer');

async function waitForSelectorPolling(page, selector, timeout = 1000, interval = 500) {
  const maxTime = Date.now() + timeout;
  while (Date.now() < maxTime) {
    try {
      const el = await page.$(selector);
      if (el) return el;
    } catch (e) {
      // ignorar errores de frame detached
    }
    await new Promise(r => setTimeout(r, interval));
  }
  throw new Error(`Timeout esperando selector: ${selector}`);
}


async function scrapeYapo() {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const url = 'https://www.yapo.cl/autos-usados/?sort=f_added&dir=desc&q=f_make.VOLVO';
  //const url = 'https://www.yapo.cl/autos-usados/region-metropolitana.1?q=f_make.VOLVO';

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 7000 });

    await waitForSelectorPolling(page, '.d3-ad-tile__title', 7000);

    const resultados = await page.evaluate(() => {
      const tiles = document.querySelectorAll('.d3-ad-tile');

      return Array.from(tiles).map(tile => {
        const tituloEl = tile.querySelector('.d3-ad-tile__title');
        const vendedorEl = tile.querySelector('.d3-ad-tile__seller');
        const precioEl = tile.querySelector('.d3-ad-tile__price');
        const linkEl = tile.querySelector('.d3-ad-tile__content a');
        const detallesEl = tile.querySelectorAll('.d3-ad-tile__details li');

        const href = linkEl ? linkEl.getAttribute('href') : null;
        const url = href ? 'https://www.yapo.cl' + href : null;
        const detalles = Array.from(detallesEl).map(li => li.innerText.trim());
        const match = url ? url.match(/\/(\d+)(?:\/)?$/) : null;
        const uuid = match ? match[1] : null;
        const precioTexto = precioEl ? (precioEl.innerText.match(/\$([0-9\.]+)/)?.[1] || null) : null;
        let datos_extra = null;
        const scripts = tile.querySelectorAll('script');

        for (const script of scripts) {
          const contenido = script.textContent.trim();
          const regex = new RegExp(`ga4addata\\[${uuid}\\]\\s*=\\s*(\\{.*\\})`, 's');
          const match = contenido.match(regex);

          if (match && match[1]) {
            try {
              datos_extra = JSON.parse(match[1]);
            } catch (e) {
              console.warn('No se pudo parsear datos_extra para uuid ' + uuid, e);
            }
          }
        }

        return {
          titulo: tituloEl ? tituloEl.innerText.trim() : null,
          vendedor: vendedorEl ? vendedorEl.querySelector('span')?.innerText.trim() : null,
          precio: precioTexto, // se formatea fuera
          uuid_aviso: uuid,
          origen_aviso: 'YAPO',
          url: url,
          anio: detalles[0],
          combustible: detalles[1],
          transmision: detalles[2],
          kilometros: detalles[3],
          categoria: datos_extra?.category || null,
          subCategoria: datos_extra?.subcategory || null,
          pais: datos_extra?.country || null,
          provincia: datos_extra?.province || null,
          comuna: datos_extra?.location || null,
          marca: datos_extra?.f_make || null,
          modelo: datos_extra?.f_model || null,
          combustible1: datos_extra?.f_fuel || null,
          transmision1: datos_extra?.f_trans || null
        };
      });
    });


    console.log(`Se encontraron ${resultados.length} autos:`);
    console.log(resultados);

  } catch (error) {
    console.error('Error durante la navegación o scraping:', error);
  } finally {
    await browser.close();
  }
}

scrapeYapo();
