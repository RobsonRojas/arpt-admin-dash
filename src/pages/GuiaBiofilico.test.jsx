import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import { GuiaBiofilico, aguardarTarefa, daLista, erroDe, linhas, paraIso } from './GuiaBiofilico';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }));

/** add-biophilic-weekly-guide, grupo 5: fila, estoque, comentários denunciados, funil e cômodos. */
beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

const lista = (estoque = { aprovadas: 2, minimo: 3, abaixo_do_minimo: true }) => ({ data: {
  itens: [{ id: 7, numero: 4, estado: 'em_revisao', titulo: 'Luz na sala', comodo: 'Sala / hall', agendada_para: null, publicada_em: null }],
  por_estado: { rascunho_ia: 1, em_revisao: 1, aprovada: 2, publicada: 0, arquivada: 0 }, estoque,
} });

describe('utilitários', () => {
  it('linhas e lista', () => {
    expect(linhas(' a \n\n b\n')).toEqual(['a', 'b']);
    expect(daLista(['a', 'b'])).toBe('a\nb');
    expect(daLista(null)).toBe('');
  });
  it('erro do servidor e data', () => {
    expect(erroDe({ response: { data: { error: 'Espécie bloqueada.' } } }, 'x')).toBe('Espécie bloqueada.');
    expect(erroDe({}, 'padrão')).toBe('padrão');
    expect(paraIso('')).toBeNull();
    expect(paraIso('2026-12-10T08:00')).toMatch(/^2026-12-10T/);
  });
});

describe('aguardarTarefa', () => {
  it('consulta até concluir e tolera erro de rede numa consulta', async () => {
    api.get.mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce({ data: { estado: 'em_andamento' } }).mockResolvedValueOnce({ data: { estado: 'concluida', resultado: { edicaoId: 3 } } });
    const t = await aguardarTarefa(1, { intervalo: 1 });
    expect(t.resultado.edicaoId).toBe(3);
    expect(api.get).toHaveBeenCalledTimes(3);
  });
  it('falha da tarefa vira erro legível', async () => {
    api.get.mockResolvedValue({ data: { estado: 'falhou', erro: 'Saída inválida' } });
    await expect(aguardarTarefa(1, { intervalo: 1 })).rejects.toMatchObject({ message: 'Saída inválida', daTarefa: true });
  });
  it('desiste ao passar do limite', async () => {
    api.get.mockResolvedValue({ data: { estado: 'em_andamento' } });
    await expect(aguardarTarefa(1, { intervalo: 5, limite: 20 })).rejects.toThrow(/demorando/);
  });
});

describe('GuiaBiofilico', () => {
  it('mostra a fila e o aviso de estoque baixo', async () => {
    api.get.mockResolvedValue(lista());
    render(<GuiaBiofilico />);
    expect(await screen.findByText('Luz na sala')).toBeTruthy();
    expect(screen.getByText(/Estoque baixo/)).toBeTruthy();
    expect(screen.getByText(/mínimo 3/)).toBeTruthy();
  });

  it('sem estoque baixo, não avisa', async () => {
    api.get.mockResolvedValue(lista({ aprovadas: 5, minimo: 3, abaixo_do_minimo: false }));
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    expect(screen.queryByText(/Estoque baixo/)).toBeNull();
  });

  it('filtra por estado pela API', async () => {
    api.get.mockResolvedValue(lista());
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText(/^Aprovada \(2\)/));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/admin/guia/edicoes', { params: { estado: 'aprovada' } }));
  });

  it('geração manual chama a API e mostra erro do provedor', async () => {
    api.get.mockResolvedValue(lista());
    api.post.mockRejectedValue({ response: { data: { error: 'Provedor de IA não configurado' } } });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Gerar edição agora'));
    expect(await screen.findByText('Provedor de IA não configurado')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/gerar');
  });

  it('geração em segundo plano: botão fica desabilitado, mostra progresso e a falha explicada', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/admin/guia/tarefas/5') return Promise.resolve({ data: { id: 5, estado: 'falhou', erro: 'O provedor de IA está indisponível.' } });
      return Promise.resolve(lista());
    });
    api.post.mockResolvedValue({ data: { tarefa: { id: 5, estado: 'em_andamento' }, ja_em_andamento: false } });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Gerar edição agora'));
    expect(await screen.findByText('O provedor de IA está indisponível.')).toBeTruthy();
    expect(screen.queryByText(/não precisa clicar de novo/)).toBeNull();
    expect(screen.getByText('Gerar edição agora').closest('button').disabled).toBe(false);
  });

  it('enquanto a tarefa roda, a lista mostra uma linha "Gerando…" e ela some ao terminar', async () => {
    let estado = 'em_andamento';
    api.get.mockImplementation((url) => {
      if (url === '/admin/guia/tarefas/5') return Promise.resolve({ data: { id: 5, estado, resultado: { edicaoId: 7 } } });
      if (url === '/admin/guia/edicoes/7') return Promise.resolve({ data: null });
      return Promise.resolve(lista());
    });
    api.post.mockResolvedValue({ data: { tarefa: { id: 5, estado: 'em_andamento' }, ja_em_andamento: false } });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText(/^Gerar edição agora/));
    expect(await screen.findByTestId('linha-gerando')).toBeTruthy();
    expect(screen.getByText('Luz na sala')).toBeTruthy();
    estado = 'falhou';
    await waitFor(() => expect(screen.queryByTestId('linha-gerando')).toBeNull(), { timeout: 5000 });
  });

  it('ao reabrir a tela, retoma a geração em andamento', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/admin/guia/tarefas/ativa') return Promise.resolve({ data: { tarefa: { id: 9, estado: 'em_andamento' } } });
      if (url === '/admin/guia/tarefas/9') return Promise.resolve({ data: { id: 9, estado: 'concluida', resultado: { edicaoId: 7 } } });
      if (url === '/admin/guia/edicoes/7') return Promise.resolve({ data: null });
      return Promise.resolve(lista());
    });
    render(<GuiaBiofilico />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/admin/guia/tarefas/9'));
  });

  it('comentários denunciados: oculta pelo endpoint certo', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url.includes('comentarios') ? { data: [{ id: 9, edicao: 4, texto: 'ofensivo', denuncias: 3, oculto: false }] } : lista()));
    api.post.mockResolvedValue({});
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Comentários denunciados'));
    expect(await screen.findByText('ofensivo')).toBeTruthy();
    await userEvent.click(screen.getByText('Ocultar'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/comentarios/9/ocultar'));
  });

  it('funil e demanda do Avise-me', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url.endsWith('/funil')
      ? { data: { edicoes: [{ numero: 4, visita: 120, clique_proposta: 14, cadastro: 3, compra: 1, compartilhamento: 8 }], avise_me: [{ proposta_id: 1, edicao: 4, tipo_peca: 'Banco baixo', pedidos: 6 }] } }
      : lista()));
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Funil e demanda'));
    expect(await screen.findByText('120')).toBeTruthy();
    expect(screen.getByText('Banco baixo')).toBeTruthy();
  });
});

describe('fotos das espécies na edição (3.3)', () => {
  const edicao = (especies) => ({ data: {
    edicao: { id: 7, numero: 4, estado: 'em_revisao', guia: 'biofilico', trilha: null, comodo_id: null }, pt: { titulo: 'Luz', corpo: 'x', dicas: [], checklist: [] }, en: null,
    especies, propostas: [], alertas: [], especies_impedidas: [],
  } });
  const FOTO = { url: 'https://inat.test/a.jpg', autor: 'Ana', licenca: 'CC BY 4.0', fonte_url: 'https://www.gbif.org/occurrence/1', qualidade: 'campo', conferida: false, aparece_no_guia: true };
  const abrir = async (especies) => {
    api.get.mockImplementation((url) => {
      if (url === '/admin/guia/edicoes/7') return Promise.resolve(edicao(especies));
      if (url === '/admin/guia/comodos') return Promise.resolve({ data: [] });
      if (url.includes('wood/species')) return Promise.resolve({ data: { especies: [] } });
      return Promise.resolve(lista());
    });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Abrir'));
    await userEvent.click(await screen.findByRole('tab', { name: /Espécies e cômodo/ }));
  };

  it('mostra a foto com crédito, classe e se aparece na página', async () => {
    await abrir([{ id: 1, nome_principal_pt: 'Jatobá', nome_cientifico: 'Hymenaea courbaril', situacao: 'PERMITIDA', ativo: true, foto: FOTO }, { id: 2, nome_principal_pt: 'Ipê', nome_cientifico: 'Handroanthus sp', situacao: 'PERMITIDA', ativo: true, foto: { ...FOTO, qualidade: 'exsicata', aparece_no_guia: false } }]);
    expect(await screen.findByText(/Foto: Ana · CC BY 4\.0 · foto de campo/)).toBeTruthy();
    expect(screen.getByText('Aparece na página')).toBeTruthy();
    expect(screen.getByText('Não aparece na página')).toBeTruthy();
    expect(screen.getAllByText('origem')[0].getAttribute('href')).toBe('https://www.gbif.org/occurrence/1');
  });

  it('"Recusar foto" pede confirmação, chama a rota e recarrega a edição', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.post.mockResolvedValue({ status: 204 });
    await abrir([{ id: 1, nome_principal_pt: 'Jatobá', nome_cientifico: 'Hymenaea courbaril', situacao: 'PERMITIDA', ativo: true, foto: FOTO }]);
    await userEvent.click(await screen.findByText('Recusar foto'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/especies/1/foto/recusar'));
    expect(await screen.findByText('Foto recusada.')).toBeTruthy();
  });

  it('sem confirmar, não recusa; sem foto, explica', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await abrir([{ id: 1, nome_principal_pt: 'Jatobá', nome_cientifico: 'Hymenaea courbaril', situacao: 'PERMITIDA', ativo: true, foto: FOTO }]);
    await userEvent.click(await screen.findByText('Recusar foto'));
    expect(api.post).not.toHaveBeenCalled();
    cleanup();
    await abrir([{ id: 1, nome_principal_pt: 'Jatobá', nome_cientifico: 'Hymenaea courbaril', situacao: 'PERMITIDA', ativo: true, foto: null }]);
    expect(await screen.findByText(/Nenhuma espécie desta edição tem foto registrada/)).toBeTruthy();
  });
});

describe('imagens da edição (5.4)', () => {
  const IMG = (papel) => ({ papel, url: `https://arpt.site/api/midias/files/guia/7/${papel}.webp`, largura: 1600, altura: 800 });
  const edicao = (imagens) => ({ data: {
    edicao: { id: 7, numero: 4, estado: 'em_revisao', guia: 'biofilico', trilha: null, comodo_id: null }, pt: { titulo: 'Luz', corpo: 'x', dicas: [], checklist: [] }, en: null,
    especies: [], propostas: [], alertas: [], especies_impedidas: [], imagens,
  } });
  const abrir = async (imagens, extra = {}) => {
    api.get.mockImplementation((url) => {
      if (extra[url]) return extra[url]();
      if (url === '/admin/guia/edicoes/7') return Promise.resolve(edicao(imagens));
      if (url === '/admin/guia/comodos') return Promise.resolve({ data: [] });
      return Promise.resolve(lista());
    });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Abrir'));
    return screen.findByTestId('bloco-imagens');
  };

  it('mostra as miniaturas com "Remover" e o botão "Gerar imagens"', async () => {
    const bloco = await abrir([IMG('capa'), IMG('ambiente')]);
    expect(bloco.querySelectorAll('img')).toHaveLength(2);
    expect(screen.getAllByText('Remover')).toHaveLength(2);
    expect(screen.getByText('Gerar imagens')).toBeTruthy();
  });

  it('sem imagens, explica que a IA só gera quando se clica', async () => {
    await abrir([]);
    expect(screen.getByText(/só gera imagens quando você clica/)).toBeTruthy();
  });

  it('"Remover" pede confirmação e chama o DELETE do papel certo', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.delete.mockResolvedValue({ status: 204 });
    await abrir([IMG('capa')]);
    await userEvent.click(screen.getByText('Remover'));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/admin/guia/edicoes/7/imagens/capa'));
    expect(await screen.findByText('Imagem removida.')).toBeTruthy();
  });

  it('sem confirmar, não remove', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await abrir([IMG('capa')]);
    await userEvent.click(screen.getByText('Remover'));
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('"Gerar imagens" fica desabilitado durante a tarefa e reabilita ao terminar', async () => {
    let liberar;
    const espera = new Promise((r) => { liberar = r; });
    api.post.mockResolvedValue({ data: { tarefa: { id: 11, estado: 'em_andamento' } } });
    await abrir([], { '/admin/guia/tarefas/11': () => espera.then(() => ({ data: { id: 11, estado: 'concluida', resultado: { edicaoId: 7, imagens: { gerou: 2, falhou: 0 } } } })) });
    await userEvent.click(screen.getByText('Gerar imagens'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/7/imagens/gerar'));
    const durante = await screen.findByText('Gerando imagens…');
    expect(durante.closest('button').disabled).toBe(true);
    liberar();
    await waitFor(() => expect(screen.getByText('Gerar imagens').closest('button').disabled).toBe(false));
  });

  it('mostra o aviso de falha da ilustração (o texto da edição não é afetado)', async () => {
    api.post.mockResolvedValue({ data: { tarefa: { id: 12, estado: 'em_andamento' } } });
    await abrir([], { '/admin/guia/tarefas/12': () => Promise.resolve({ data: { id: 12, estado: 'concluida', resultado: { edicaoId: 7, imagens: { gerou: 0, falhou: 1, motivo: 'Falha do provedor de imagem: limite do provedor atingido.' } } } }) });
    await userEvent.click(screen.getByText('Gerar imagens'));
    expect((await screen.findByTestId('aviso-imagens')).textContent).toMatch(/limite do provedor/);
  });

  it('recurso desligado (503): mostra a mensagem do servidor', async () => {
    api.post.mockRejectedValue({ response: { data: { error: 'As ilustrações por IA estão desligadas neste ambiente.' } } });
    await abrir([]);
    await userEvent.click(screen.getByText('Gerar imagens'));
    expect(await screen.findByText(/desligadas neste ambiente/)).toBeTruthy();
  });

  it('na fila, a geração manual avisa quando a edição saiu sem ilustrações', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/admin/guia/tarefas/5') return Promise.resolve({ data: { id: 5, estado: 'concluida', resultado: { edicaoId: 7, imagens: { gerou: 0, falhou: 1, motivo: 'Limite diário de imagens atingido. Tente amanhã.' } } } });
      if (url === '/admin/guia/edicoes/7') return Promise.resolve(edicao([]));
      if (url === '/admin/guia/comodos') return Promise.resolve({ data: [] });
      return Promise.resolve(lista());
    });
    api.post.mockResolvedValue({ data: { tarefa: { id: 5, estado: 'em_andamento' }, ja_em_andamento: false } });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Gerar edição agora'));
    expect((await screen.findByTestId('aviso-imagens-geracao')).textContent).toMatch(/Limite diário/);
  });
});
