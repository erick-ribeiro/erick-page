// The three work sections open with a short summary. The original copy stays in the HTML
// (so search engines still read it) and is revealed in place by an accessible disclosure.
import { test, expect, type Page } from '@playwright/test';
import { LANGS, type Lang, openAt } from './site';

const SECTIONS = ['#harness', '#producao', '#playwright'] as const;
const UNCHANGED = ['.hero', '#trajetoria', '#textos', '#contato'] as const;

const COPY: Record<
  Lang,
  {
    more: string;
    less: string;
    summaries: Record<(typeof SECTIONS)[number], string>;
    full: Record<(typeof SECTIONS)[number], string>;
  }
> = {
  pt: {
    more: 'Ler mais',
    less: 'Ler menos',
    summaries: {
      '#harness':
        'Com o harness de IA, as tarefas ficam menos tempo paradas em QA e eu acho mais defeitos por hora de teste. Um segundo agente revisa o plano de teste, e hooks impedem que o agente grave qualquer coisa sem o meu ok.',
      '#producao':
        'Implantei na Atlas testes que percorrem os fluxos críticos de pagamento em produção ao longo do dia e alertam um canal do Slack com responsável quando um passo falha. Os testes param antes de causar efeitos colaterais, como no Pix, em que geram o QR Code sem pagar.',
      '#playwright':
        'Em 2024, propus na Atlas a primeira suíte em Playwright com TypeScript, que virou o padrão, e continuo entre os principais contribuidores. Na Acerto, troquei os specs Cypress copiados para cada credor por um único spec orientado a dados para todos eles.',
    },
    full: {
      '#harness': 'Uma skill orquestradora conhece o ciclo da tarefa de teste',
      '#producao': 'Implantei na Atlas testes que fazem o caminho do usuário nos fluxos críticos de pagamento',
      '#playwright': 'Já montei suíte grande em Cypress e em Playwright',
    },
  },
  en: {
    more: 'Read more',
    less: 'Read less',
    summaries: {
      '#harness':
        'With my AI harness, tasks spend less time sitting in QA and I find more defects per hour of testing. A second agent reviews the test plan, and hooks prevent the agent from writing anything without my approval.',
      '#producao':
        'At Atlas, I rolled out tests that walk through critical payment flows in production throughout the day and alert a Slack channel with an owner when a step fails. The tests stop before any side effect, as with Pix, where they generate the QR Code without paying.',
      '#playwright':
        "In 2024, I proposed Atlas's first Playwright suite with TypeScript, which became the standard, and I'm still one of its main contributors. At Acerto, I replaced the Cypress specs copied for each creditor with a single data-driven spec for all of them.",
    },
    full: {
      '#harness': 'An orchestrator skill knows the life cycle of a test task',
      '#producao': 'At Atlas, I rolled out tests that walk the user’s path through the critical payment flows',
      '#playwright': 'I’ve built large suites in Cypress and in Playwright',
    },
  },
  es: {
    more: 'Leer más',
    less: 'Leer menos',
    summaries: {
      '#harness':
        'Con el harness de IA, las tareas se quedan menos tiempo paradas en QA y encuentro más defectos por hora de prueba. Un segundo agente revisa el plan de prueba, y los hooks impiden que el agente escriba cualquier cosa sin mi ok.',
      '#producao':
        'Implementé en Atlas pruebas que recorren los flujos críticos de pago en producción a lo largo del día y alertan a un canal de Slack con un responsable cuando un paso falla. Las pruebas se detienen antes de causar efectos secundarios, como en Pix, donde generan el código QR sin pagar.',
      '#playwright':
        'En 2024, propuse en Atlas la primera suite en Playwright con TypeScript, que se volvió el estándar, y sigo entre los principales contribuidores. En Acerto, cambié los specs Cypress copiados para cada acreedor por un único spec orientado a datos para todos ellos.',
    },
    full: {
      '#harness': 'Una skill orquestadora conoce el ciclo de la tarea de prueba',
      '#producao': 'Implementé en Atlas pruebas que hacen el recorrido del usuario en los flujos críticos de pago',
      '#playwright': 'Ya armé suites grandes en Cypress y en Playwright',
    },
  },
};

async function disclosure(page: Page, section: string) {
  return page.locator(`${section} details.ler`);
}

for (const lang of ['pt', 'en', 'es'] as const) {
  test(`${lang}: summaries stay visible, full copy stays in the HTML and opens from the keyboard`, async ({ page }) => {
    await openAt(page, LANGS[lang].home);
    const copy = COPY[lang];
    const html = await page.content();

    for (const section of SECTIONS) {
      const details = await disclosure(page, section);
      const summary = details.locator('summary');
      const full = details.locator('p').first();

      await expect(page.locator(section).getByText(copy.summaries[section], { exact: true })).toBeVisible();
      await expect(summary).toBeVisible();
      await expect(summary).toHaveAccessibleName(copy.more);
      expect(html, `${section} full copy in HTML`).toContain(copy.full[section]);
      await expect(full).toBeHidden();
      await expect(details).not.toHaveAttribute('open', '');

      const box = await summary.boundingBox();
      expect(box, `${section} summary box`).toBeTruthy();
      expect(box!.height, `${section} tap height`).toBeGreaterThanOrEqual(44);
      expect(box!.width, `${section} tap width`).toBeGreaterThanOrEqual(44);

      await summary.focus();
      await expect(summary).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(details).toHaveAttribute('open', '');
      await expect(full).toBeVisible();
      await expect(summary).toHaveAccessibleName(copy.less);

      await page.keyboard.press('Enter');
      await expect(details).not.toHaveAttribute('open', '');
      await expect(full).toBeHidden();
      await expect(summary).toHaveAccessibleName(copy.more);
    }

    for (const section of UNCHANGED) {
      await expect(page.locator(`${section} details`)).toHaveCount(0);
      await expect(page.locator(section).getByText(copy.more, { exact: true })).toHaveCount(0);
    }
  });
}

test('print shows the full copy of the three sections', { tag: '@once' }, async ({ page }) => {
  await openAt(page, LANGS.pt.home);
  await page.emulateMedia({ media: 'print' });
  for (const section of SECTIONS) {
    await expect(page.locator(`${section} details.ler p`).first()).toBeVisible();
    await expect(page.locator(`${section} details.ler summary`)).toBeHidden();
  }
});
