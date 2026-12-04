import { expect, test } from '@playwright/test';

const env = process.env;
const orgName = (key) => env[key];
const value = (key) => env[key];
const required = (...keys) => keys.every((key) => Boolean(env[key]?.trim()));
const regexEscape = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

async function signIn(page, { email, password, organization, requireOrganizationPicker = false }) {
  await page.goto('/');
  await page.getByLabel('Endereço de E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar no Dashboard' }).click();

  const selector = page.getByRole('heading', { name: 'Escolha a organização' });
  const crmButton = page.getByRole('button', { name: 'CRM', exact: true }).first();
  await Promise.race([selector.waitFor({ state: 'visible' }), crmButton.waitFor({ state: 'visible' })]);
  if (requireOrganizationPicker) await expect(selector).toBeVisible();
  if (await selector.isVisible()) {
    await page.getByRole('button', { name: new RegExp(regexEscape(organization), 'u') }).click();
  }
  await expect(page.getByRole('button', { name: 'CRM', exact: true }).first()).toBeVisible();
}

async function openCrm(page) {
  await page.getByRole('button', { name: 'CRM', exact: true }).first().click();
  await expect(page.getByRole('navigation', { name: 'Seções principais do CRM' }).getByRole('button', { name: 'Pipeline' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ferramentas do pipeline' })).toBeVisible();
}

async function openCommercialArea(page, label) {
  const directAction = page.getByRole('button', { name: label, exact: true });
  if (await directAction.isVisible().catch(() => false)) {
    await directAction.click();
    return;
  }
  await page.getByRole('button', { name: 'Mais opções do CRM' }).click();
  await page.getByRole('menu', { name: 'Outras áreas comerciais' }).getByRole('menuitem', { name: label }).click();
}

async function createDeal(page, title, { ownerMembershipId } = {}) {
  await page.getByRole('button', { name: 'Novo negócio' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo negócio' });
  await dialog.getByLabel('Título da oportunidade *').fill(title);
  await dialog.getByLabel('Valor estimado em BRL').fill('R$ 1.250,00');
  if (ownerMembershipId) await dialog.getByLabel('Consultor responsável').selectOption(ownerMembershipId);
  await dialog.getByRole('button', { name: 'Criar negócio' }).click();
  await expect(page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') })).toBeVisible();
}

test('login, organização anual com CRM habilitado e ciclo operacional do negócio', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG', 'CRM_E2E_OWNER_MEMBERSHIP_ID', 'CRM_E2E_OWNER_NAME', 'CRM_E2E_SELLER_MEMBERSHIP_ID', 'CRM_E2E_SELLER_NAME'), 'Configure memberships OWNER/SELLER e organização descartável com intelligentCrm.');
  await signIn(page, {
    email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'),
    organization: orgName('CRM_E2E_ANNUAL_ORG'),
  });
  await openCrm(page);

  const title = `E2E WON ${Date.now()}`;
  await createDeal(page, title, { ownerMembershipId: value('CRM_E2E_OWNER_MEMBERSHIP_ID') });
  await page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') }).click();
  const detail = page.getByRole('dialog');
  await detail.getByRole('button', { name: 'Editar oportunidade' }).click();
  await expect(detail.getByRole('button', { name: 'Salvar alterações' })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Salvando' })).toHaveCount(0);
  await detail.locator('[name="title"]').fill(`${title} editado`);
  await detail.getByRole('button', { name: 'Salvar alterações' }).click();
  await detail.getByLabel(new RegExp(`Mover ${regexEscape(title)} editado de etapa`, 'u')).selectOption({ label: 'Negociação' });
  await detail.getByLabel('Resultado do fechamento').selectOption('WON');
  await detail.getByPlaceholder('Valor final para ganho').fill('R$ 1.500,00');
  await detail.getByRole('button', { name: 'Registrar fechamento' }).click();

  await detail.locator('[name="newOwnerMembershipId"]').selectOption(value('CRM_E2E_SELLER_MEMBERSHIP_ID'));
  await detail.getByRole('button', { name: 'Transferir', exact: true }).click();
  await expect(detail).toContainText(`${value('CRM_E2E_SELLER_NAME')} / ${value('CRM_E2E_OWNER_NAME')}`);

  page.on('dialog', (dialog) => dialog.accept());
  await detail.getByRole('button', { name: 'Arquivar', exact: true }).click();
  await openCommercialArea(page, 'Negócios finalizados');
  await expect(page.getByRole('heading', { name: 'Negócios arquivados' })).toBeVisible();
  await expect(page.getByText(`${title} editado`, { exact: true })).toBeVisible();
  await page.reload();
  await openCrm(page);
  await openCommercialArea(page, 'Negócios finalizados');
  await page.getByRole('button', { name: 'Restaurar', exact: true }).last().click();
  await expect(page.getByText(`${title} editado`, { exact: true })).toBeVisible();
});

test('fechamento LOST exige motivo e aparece em Finalizados sem ser ganho', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG'), 'Configure uma conta OWNER com CRM habilitado.');
  await signIn(page, { email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  const title = `E2E LOST ${Date.now()}`;
  await createDeal(page, title);
  await page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') }).click();
  const detail = page.getByRole('dialog');
  await detail.getByLabel('Resultado do fechamento').selectOption('LOST');
  await detail.getByPlaceholder('Motivo obrigatório para perda').fill('Encerramento E2E');
  await detail.getByRole('button', { name: 'Registrar fechamento' }).click();
  await openCommercialArea(page, 'Negócios finalizados');
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await expect(page.getByText(/LOST/u).first()).toBeVisible();
});

test('OWNER configura etapas, consulta painel e não vê metas indisponíveis', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG', 'CRM_E2E_SELLER_MEMBERSHIP_ID'), 'Configure OWNER, vendedor e organização CRM de teste.');
  await signIn(page, { email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  await page.getByRole('button', { name: 'Colunas', exact: true }).click();
  const stages = page.getByRole('dialog', { name: 'Configurar etapas' });
  const stageName = `E2E ${Date.now()}`;
  await stages.getByPlaceholder('Nome da nova etapa').fill(stageName);
  await stages.getByRole('button', { name: 'Adicionar', exact: true }).click();
  let stageRow = stages.getByRole('article').filter({ has: stages.getByLabel(`Nome da etapa ${stageName}`) });
  await expect(stageRow).toBeVisible();
  await stageRow.getByLabel(`Nome da etapa ${stageName}`).fill(`${stageName} editada`);
  await stageRow.getByRole('button', { name: 'Salvar', exact: true }).click();
  stageRow = stages.getByRole('article').filter({ has: stages.getByLabel(`Nome da etapa ${stageName} editada`) });
  if (await stageRow.getByRole('button', { name: `Mover ${stageName} editada para cima` }).isEnabled()) {
    await stageRow.getByRole('button', { name: `Mover ${stageName} editada para cima` }).click();
  }
  await stageRow.getByLabel(`Etapa substituta para ${stageName} editada`).selectOption({ index: 1 });
  page.on('dialog', (dialog) => dialog.accept());
  await stageRow.getByRole('button', { name: 'Desativar', exact: true }).click();
  await expect(stages.getByText(`${stageName} editada · identidade preservada`)).toBeVisible();
  await stages.getByRole('button', { name: 'Fechar configuração' }).click();

  await page.getByRole('button', { name: 'Painel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Metas', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Painel executivo de métricas agro' })).toBeVisible();
  await expect(page.getByText('Consultores em atividade', { exact: true })).toBeVisible();
});

test('SELLER consulta o tenant, mas não edita negócio de outra pessoa nem configura CRM', async ({ page }) => {
  test.skip(!required('CRM_E2E_SELLER_EMAIL', 'CRM_E2E_SELLER_PASSWORD', 'CRM_E2E_ANNUAL_ORG', 'CRM_E2E_OTHER_OWNER_DEAL'), 'Configure conta SELLER e negócio de outro vendedor na organização de teste.');
  await signIn(page, { email: value('CRM_E2E_SELLER_EMAIL'), password: value('CRM_E2E_SELLER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  const ownDeal = `E2E SELLER ${Date.now()}`;
  await createDeal(page, ownDeal);
  await page.getByRole('button', { name: new RegExp(regexEscape(ownDeal), 'u') }).click();
  const ownDetail = page.getByRole('dialog');
  await ownDetail.getByRole('button', { name: 'Editar oportunidade' }).click();
  await ownDetail.locator('[name="title"]').fill(`${ownDeal} editado`);
  await ownDetail.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(ownDetail).toContainText(`${ownDeal} editado`);
  await ownDetail.getByRole('button', { name: 'Fechar', exact: true }).click();
  await page.getByRole('button', { name: 'Responsável' }).click();
  await expect(page.getByRole('option', { name: 'Toda a equipe' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('option', { name: 'Minha carteira' }).click();
  await page.getByLabel('Buscar', { exact: true }).fill(value('CRM_E2E_OTHER_OWNER_DEAL'));
  await expect(page.getByText(value('CRM_E2E_OTHER_OWNER_DEAL'), { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Responsável' }).click();
  await page.getByRole('option', { name: 'Toda a equipe' }).click();
  await page.getByLabel('Buscar', { exact: true }).fill(value('CRM_E2E_OTHER_OWNER_DEAL'));
  await page.getByRole('button', { name: new RegExp(regexEscape(value('CRM_E2E_OTHER_OWNER_DEAL')), 'u') }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('button', { name: 'Editar oportunidade' })).toHaveCount(0);
  await expect(detail.getByLabel(/Mover .* de etapa/u)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Colunas', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Painel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Metas', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Painel executivo de métricas agro' })).toBeVisible();
});

test('SELLER cadastra cliente e fazenda na organização autorizada', async ({ page }) => {
  test.skip(!required('CRM_E2E_SELLER_EMAIL', 'CRM_E2E_SELLER_PASSWORD', 'CRM_E2E_ANNUAL_ORG'), 'Configure SELLER e organização descartável com CRM habilitado.');
  await signIn(page, { email: value('CRM_E2E_SELLER_EMAIL'), password: value('CRM_E2E_SELLER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  await openCommercialArea(page, 'Gerenciar clientes');
  const suffix = Date.now();
  const customerName = `Cliente Seller E2E ${suffix}`;
  const farmName = `Fazenda Seller E2E ${suffix}`;
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  const customerDialog = page.getByRole('dialog', { name: 'Novo cliente' });
  await customerDialog.getByPlaceholder('Cliente/produtor').fill(customerName);
  const customerResponsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/dashboard/crm/customers');
  await customerDialog.getByRole('button', { name: 'Cadastrar' }).click();
  const customerResponse = await customerResponsePromise;
  expect(customerResponse.ok()).toBeTruthy();
  expect(new Headers(customerResponse.request().headers()).get('x-organization-id')).toBeTruthy();
  await expect(page.getByText(customerName, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: customerName, exact: true }).click();
  await page.getByRole('button', { name: /Fazendas/ }).click();
  await page.getByRole('button', { name: '+ Nova fazenda' }).click();
  const farmForm = page.locator('form').filter({ has: page.getByPlaceholder('Ex.: Fazenda Alvorada') });
  await farmForm.getByPlaceholder('Ex.: Fazenda Alvorada').fill(farmName);
  await farmForm.getByPlaceholder('Ex.: Cuiabá').fill('Rio Verde');
  await farmForm.locator('select[name="state"]').selectOption('GO');
  const farmResponsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && /\/dashboard\/crm\/customers\/[^/]+\/farms$/u.test(new URL(response.url()).pathname));
  await farmForm.getByRole('button', { name: 'Salvar fazenda' }).click();
  const farmResponse = await farmResponsePromise;
  expect(farmResponse.ok()).toBeTruthy();
  const farmEnvelope = await farmResponse.json();
  const farm = farmEnvelope.data ?? farmEnvelope;
  expect(farm.customerId).toBeTruthy();
  await expect(page.getByText(farmName, { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: /Contatos/ }).click();
  await page.getByRole('button', { name: '+ Novo contato' }).click();
  const contactForm = page.locator('form').filter({ has: page.getByPlaceholder('Ex.: João Ferreira') });
  await contactForm.getByPlaceholder('Ex.: João Ferreira').fill('João Ferreira');
  const phone = contactForm.getByPlaceholder('Ex.: (11) 98765-4321');
  await phone.fill('11987654321');
  await expect(phone).toHaveValue('(11) 98765-4321');
  await contactForm.getByPlaceholder('Ex.: joao@fazenda.com.br').fill('joao@fazenda.com.br');
  await contactForm.getByPlaceholder('Ex.: Diretor comercial').fill('Diretor comercial');
  await page.getByRole('tab', { name: /Fazendas/ }).click();
  await page.getByRole('tab', { name: /Contatos/ }).click();
  await expect(phone).toHaveValue('(11) 98765-4321');
  const contactResponsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && /\/dashboard\/crm\/customers\/[^/]+\/contacts$/u.test(new URL(response.url()).pathname));
  await contactForm.getByRole('button', { name: 'Salvar contato' }).click();
  const contactResponse = await contactResponsePromise;
  expect(contactResponse.ok()).toBeTruthy();
  expect(contactResponse.request().postDataJSON().phoneE164).toBe('+5511987654321');
  await expect(page.getByText('João Ferreira', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 800, height: 900 });
  await expect(page.locator('aside').filter({ has: page.getByText(/^Clientes \(/u) })).toBeHidden();
  await expect(page.getByRole('button', { name: '‹ Voltar à lista' })).toBeVisible();
  await page.getByRole('button', { name: '‹ Voltar à lista' }).click();
  await expect(page.locator('aside').filter({ has: page.getByText(/^Clientes \(/u) })).toBeVisible();
  await page.getByRole('button', { name: customerName, exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('aside').filter({ has: page.getByText(/^Clientes \(/u) })).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tabTransitionDuration = await page.locator('.crm-customer-tab').first().evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(tabTransitionDuration).toBe('0s');
});

test('CRM sem capability não abre as telas nem carrega dados comerciais', async ({ page }) => {
  test.skip(!required('CRM_E2E_BLOCKED_EMAIL', 'CRM_E2E_BLOCKED_PASSWORD', 'CRM_E2E_BLOCKED_ORG'), 'Configure usuário/organização sem intelligentCrm.');
  await signIn(page, { email: value('CRM_E2E_BLOCKED_EMAIL'), password: value('CRM_E2E_BLOCKED_PASSWORD'), organization: orgName('CRM_E2E_BLOCKED_ORG') });
  const crmButton = page.getByRole('button', { name: 'CRM', exact: true }).first();
  await crmButton.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo negócio' })).toHaveCount(0);
  await expect(page.getByText('Volume por etapa')).toHaveCount(0);
});

test('seleção explícita e isolamento: outro tenant não expõe o negócio do primeiro', async ({ page }) => {
  test.skip(!required('CRM_E2E_MULTI_ORG_EMAIL', 'CRM_E2E_MULTI_ORG_PASSWORD', 'CRM_E2E_TENANT_B_ORG', 'CRM_E2E_CROSS_TENANT_DEAL'), 'Configure usuário multi-organização e fixture de negócio exclusiva do tenant A.');
  await signIn(page, { email: value('CRM_E2E_MULTI_ORG_EMAIL'), password: value('CRM_E2E_MULTI_ORG_PASSWORD'), organization: orgName('CRM_E2E_TENANT_B_ORG'), requireOrganizationPicker: true });
  await openCrm(page);
  await page.getByLabel('Buscar', { exact: true }).fill(value('CRM_E2E_CROSS_TENANT_DEAL'));
  await expect(page.getByText(value('CRM_E2E_CROSS_TENANT_DEAL'), { exact: true })).toHaveCount(0);
});

test('OWNER cadastra e edita cliente, vincula ao negócio e preserva a edição durante a busca', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG'), 'Configure OWNER e organização descartável com CRM.');
  await signIn(page, { email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  const customerName = `Cliente E2E ${Date.now()}`;
  await openCommercialArea(page, 'Gerenciar clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  const customerDialog = page.getByRole('dialog', { name: 'Novo cliente' });
  await customerDialog.getByPlaceholder('Cliente/produtor').fill(customerName);
  await customerDialog.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.getByText(customerName, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: customerName, exact: true }).click();
  await page.getByRole('button', { name: 'Editar cadastro' }).click();
  await page.locator('[name="displayName"]').fill(`${customerName} atualizado`);
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText(`${customerName} atualizado`, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Pipeline', exact: true }).click();
  const title = `Negócio cliente E2E ${Date.now()}`;
  await createDeal(page, title);
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  const patchRequests = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && /\/dashboard\/crm\/deals\/[^/]+$/u.test(new URL(request.url()).pathname)) patchRequests.push(request);
  });
  await page.getByRole('button', { name: `Editar ${title}` }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: 'Editar oportunidade' })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
  await expect(detail.locator('#crm-save-deal')).toHaveText('Salvar alterações');
  expect(patchRequests).toHaveLength(0);
  await detail.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(detail.getByRole('button', { name: 'Editar oportunidade' })).toBeVisible();
  await detail.getByRole('button', { name: 'Editar oportunidade' }).click();
  await detail.locator('[name="title"]').press('Enter');
  await expect(detail.getByRole('heading', { name: 'Editar oportunidade' })).toBeVisible();
  expect(patchRequests).toHaveLength(0);
  const draftTitle = `${title} editado`;
  await detail.locator('[name="title"]').fill(draftTitle);
  await detail.getByLabel('Valor estimado em BRL').fill('R$ 1.234,56');
  await detail.getByLabel('Prioridade').selectOption('HIGH');
  await detail.getByLabel('Previsão de fechamento').fill('30/10/2026');
  await detail.getByLabel('Buscar cliente').fill(`${customerName} atualizado`);
  await detail.getByLabel('Buscar cliente').press('Enter');
  await expect(detail.getByRole('heading', { name: 'Editar oportunidade' })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
  await expect(detail.getByRole('button', { name: 'Salvando' })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: `${customerName} atualizado` })).toBeVisible();
  const farmsLoaded = page.waitForResponse((response) => /\/dashboard\/crm\/customers\/[^/]+\/farms/u.test(new URL(response.url()).pathname));
  await detail.getByRole('button', { name: `${customerName} atualizado` }).click();
  await farmsLoaded;
  await expect(detail.getByRole('heading', { name: 'Editar oportunidade' })).toBeVisible();
  await expect(detail.locator('[name="title"]')).toHaveValue(draftTitle);
  await expect(detail.getByLabel('Valor estimado em BRL')).toHaveValue('R$ 1.234,56');
  await expect(detail.getByLabel('Prioridade')).toHaveValue('HIGH');
  await expect(detail.getByLabel('Previsão de fechamento')).toHaveValue('30/10/2026');
  await expect(detail.locator('#crm-save-deal')).toHaveText('Salvar alterações');
  expect(patchRequests).toHaveLength(0);
  const patchResponse = page.waitForResponse((response) => response.request().method() === 'PATCH' && /\/dashboard\/crm\/deals\/[^/]+$/u.test(new URL(response.url()).pathname));
  await detail.getByRole('button', { name: 'Salvar alterações' }).click();
  const savedResponse = await patchResponse;
  expect(savedResponse.ok()).toBeTruthy();
  expect(patchRequests).toHaveLength(1);
  const patchBody = patchRequests[0].postDataJSON();
  expect(patchBody.customerId).toBeTruthy();
  expect(patchBody.expectedVersion).toBeGreaterThan(0);
  await expect(detail).toContainText(`${customerName} atualizado`);
  await expect(detail).toContainText(draftTitle);
  await page.reload();
  await openCrm(page);
  await page.getByLabel('Buscar', { exact: true }).fill(draftTitle);
  await page.getByRole('button', { name: new RegExp(regexEscape(draftTitle), 'u') }).click();
  const persistedDetail = page.getByRole('dialog');
  await expect(persistedDetail).toContainText(`${customerName} atualizado`);
  await expect(persistedDetail).toContainText('R$ 1.234,56');
  await expect(persistedDetail).toContainText('30/10/2026');
});

test('criação no painel relacionado de cliente e fazenda usa IDs reais ao criar negócio', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG'), 'Configure OWNER e organização descartável com CRM.');
  await signIn(page, { email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  const suffix = Date.now();
  const title = `Negócio com fazenda E2E ${suffix}`;
  const customer = `Cliente E2E ${suffix}`;
  const farmName = `Fazenda E2E ${suffix}`;
  await page.getByRole('button', { name: 'Novo negócio' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo negócio' });
  await dialog.getByLabel('Título da oportunidade *').fill(title);
  await dialog.getByRole('button', { name: 'Selecionar cliente' }).click();
  const customerPanel = dialog.getByRole('region', { name: 'Selecionar cliente' });
  await customerPanel.getByLabel('Buscar cliente').fill(customer);
  const createCustomerResponse = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/dashboard/crm/customers');
  await customerPanel.getByRole('button', { name: new RegExp(`Criar e selecionar .*${regexEscape(customer)}`, 'u') }).click();
  const customerResponse = await createCustomerResponse;
  expect(customerResponse.ok()).toBeTruthy();
  const customerEnvelope = await customerResponse.json();
  const createdCustomer = customerEnvelope.data ?? customerEnvelope;
  expect(createdCustomer.id).toBeTruthy();
  expect(customerResponse.request().headers()['idempotency-key']).toBeTruthy();
  await customerPanel.getByRole('button', { name: 'Confirmar cliente' }).click();
  await expect(dialog.getByText(customer, { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Criar nova fazenda' }).click();
  const farmPanel = dialog.getByRole('region', { name: 'Selecionar ou criar fazenda' });
  await farmPanel.getByRole('button', { name: 'Criar fazenda' }).click();
  await farmPanel.getByLabel('Nome da fazenda').fill(farmName);
  await farmPanel.getByLabel('Município').fill('Rio Verde');
  await farmPanel.getByLabel('UF (opcional)').selectOption('GO');
  const createFarmResponse = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === `/dashboard/crm/customers/${createdCustomer.id}/farms`);
  await farmPanel.getByRole('button', { name: 'Cadastrar e selecionar' }).click();
  const farmResponse = await createFarmResponse;
  expect(farmResponse.ok()).toBeTruthy();
  const farmEnvelope = await farmResponse.json();
  const createdFarm = farmEnvelope.data ?? farmEnvelope;
  expect(createdFarm.customerId).toBe(createdCustomer.id);
  expect(farmResponse.request().headers()['idempotency-key']).toBeTruthy();
  await expect(dialog.getByText(new RegExp(regexEscape(farmName), 'u'))).toBeVisible();
  const createDealResponse = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/dashboard/crm/deals');
  await dialog.getByRole('button', { name: 'Criar negócio' }).click();
  const dealResponse = await createDealResponse;
  expect(dealResponse.ok()).toBeTruthy();
  const dealRequest = dealResponse.request();
  const dealBody = dealRequest.postDataJSON();
  expect(dealBody.customerId).toBe(createdCustomer.id);
  expect(dealBody.farmId).toBe(createdFarm.id);
  expect(dealRequest.headers()['idempotency-key']).toBeTruthy();
  await page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') }).click();
  await expect(page.getByRole('dialog')).toContainText(customer);
  await expect(page.getByRole('dialog')).toContainText(farmName);
  await page.reload();
  await openCrm(page);
  await page.getByLabel('Buscar', { exact: true }).fill(title);
  await page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') }).click();
  await expect(page.getByRole('dialog')).toContainText(customer);
  await expect(page.getByRole('dialog')).toContainText(farmName);
});

test('cliente criado no painel fica vinculado e é reutilizado ao criar negócio', async ({ page }) => {
  test.skip(!required('CRM_E2E_OWNER_EMAIL', 'CRM_E2E_OWNER_PASSWORD', 'CRM_E2E_ANNUAL_ORG'), 'Configure OWNER e organização descartável com CRM habilitado.');
  await signIn(page, { email: value('CRM_E2E_OWNER_EMAIL'), password: value('CRM_E2E_OWNER_PASSWORD'), organization: orgName('CRM_E2E_ANNUAL_ORG') });
  await openCrm(page);
  const suffix = Date.now();
  const title = `Negócio com cliente pendente E2E ${suffix}`;
  const customer = `Cliente pendente E2E ${suffix}`;
  await page.getByRole('button', { name: 'Novo negócio' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo negócio' });
  await dialog.getByLabel('Título da oportunidade *').fill(title);
  await dialog.getByRole('button', { name: 'Selecionar cliente' }).click();
  const customerPanel = dialog.getByRole('region', { name: 'Selecionar cliente' });
  await customerPanel.getByLabel('Buscar cliente').fill(customer);
  const customerResponsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/dashboard/crm/customers');
  await customerPanel.getByRole('button', { name: new RegExp(`Criar e selecionar .*${regexEscape(customer)}`, 'u') }).click();
  const customerResponse = await customerResponsePromise;
  expect(customerResponse.ok()).toBeTruthy();
  const customerEnvelope = await customerResponse.json();
  const createdCustomer = customerEnvelope.data ?? customerEnvelope;
  await customerPanel.getByRole('button', { name: 'Confirmar cliente' }).click();
  const dealResponsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/dashboard/crm/deals');
  await dialog.getByRole('button', { name: 'Criar negócio' }).click();
  const dealResponse = await dealResponsePromise;
  expect(dealResponse.ok()).toBeTruthy();
  const dealBody = dealResponse.request().postDataJSON();
  expect(dealBody.customerId).toBe(createdCustomer.id);
  expect(customerResponse.request().headers()['idempotency-key']).toBeTruthy();
  expect(dealResponse.request().headers()['idempotency-key']).toBeTruthy();
  await expect(page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') })).toBeVisible();
  await page.reload();
  await openCrm(page);
  await page.getByLabel('Buscar', { exact: true }).fill(title);
  await page.getByRole('button', { name: new RegExp(regexEscape(title), 'u') }).click();
  await expect(page.getByRole('dialog')).toContainText(customer);
});
