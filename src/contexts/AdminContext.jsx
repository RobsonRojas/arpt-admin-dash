import React, { createContext, useContext, useState, useEffect } from 'react';
import {
    INITIAL_NECROMASSA,
    MOCK_SPONSORS
} from '../constants/mockData';
import { api } from '../services/api.js';
import { useAuth } from './AuthContext';
import { recordAudit } from '../services/auditLog';

// Criar o Context
const AdminContext = createContext();

// Hook personalizado para usar o context
export const useAdmin = () => {
    const context = useContext(AdminContext);
    if (!context) {
        throw new Error('useAdmin deve ser usado dentro de um AdminProvider');
    }
    return context;
};

// Provider do Context
export const AdminProvider = ({ children }) => {
    const { user } = useAuth();
    // ==================== ESTADOS ====================
    const urlMidiasFiles = "https://arpt.site/api/midias/files/";

    // Navegação
    const [mobileOpen, setMobileOpen] = useState(false);

    // Dados
    const [projects, setProjects] = useState([]);
    const [properties, setProperties] = useState([]);
    const [statuses, setStatuses] = useState([]);
    const [necromassaRequests, setNecromassaRequests] = useState(INITIAL_NECROMASSA);
    const [sponsors] = useState(MOCK_SPONSORS);

    // Gerenciamento de Projetos
    const [openCadastro, setOpenCadastro] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [selectedProject, setSelectedProject] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [filterStatus, setFilterStatus] = useState("Todos");

    const getProjects = async () => {
        try {
            const response = await api.get("/manejos");
            setProjects(response.data);
        } catch (error) {
            console.error("Error fetching projects:", error);
        }
    }

    // Helper: normaliza payload para API (tipos e campos exigidos)
    // Synchronize API headers whenever user state changes
    useEffect(() => {
        const syncAuthHeader = async () => {
            if (user) {
                try {
                    const token = await user.getIdToken();
                    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
                    console.log("[AdminContext] Global Auth Header Sync Successful");
                } catch (error) {
                    console.error("[AdminContext] Error syncing auth header:", error);
                }
            } else {
                delete api.defaults.headers.common['Authorization'];
            }
        };

        syncAuthHeader();
    }, [user]);

    const normalizeProjectForApi = (p) => {
        const statusMap = {
            'Em breve': 1,
            'Aguardando inventario': 2,
            'Inventariado': 3,
            'Finalizado prospecção': 4,
            'Em captação': 5,
            // Fallback para possíveis desc_status antigos
            'Em Análise': 2,
            'Ativo': 3,
        };

        const numericStatus = (() => {
            if (p == null) return 1;
            // Se já vier status numérico
            if (typeof p.status === 'number' && p.status > 0) return p.status;
            const st = Number(p.status);
            if (!Number.isNaN(st) && st > 0) return st;

            // Se vier id_status numérico
            if (p.id_status != null) {
                const is = Number(p.id_status);
                if (!Number.isNaN(is) && is > 0) return is;
            }
            // cod_status existente
            if (p.cod_status != null) {
                const cs = Number(p.cod_status);
                if (!Number.isNaN(cs) && cs > 0) return cs;
            }
            // desc_status mapeado
            if (p.desc_status && statusMap[p.desc_status]) return statusMap[p.desc_status];
            // status textual comum
            if (typeof p.status === 'string' && statusMap[p.status]) return statusMap[p.status];

            return 1;
        })();

        // Mapear apenas os campos que a API espera para UPDATE
        const payload = {
            id: p.id,
            descricao: p.descricao || '',
            descricao_en: p.descricao_en || '',
            resumo: p.resumo || '',
            resumo_en: p.resumo_en || '',
            detalhes: p.detalhes || '',
            detalhes_en: p.detalhes_en || '',
            estado: p.estado || '',
            municipio: p.municipio || '',
            potencial: p.potencial || '',
            tamanho: Number(p.tamanho || 0),
            unidade_medida: p.unidade_medida || 'ha',
            latitude: Number(p.latitude || 0),
            longitude: Number(p.longitude || 0),
            ranking: Number(p.ranking || 0),
            custo_operacional: Number(p.custo_operacional || 0),
            valor_arrecadado: Number(p.valor_arrecadado || 0),
            url_doacao: p.url_doacao || '',
            id_status: numericStatus,
            // Campos opcionais que podem estar no objeto
            ...(p.data_inicio && { data_inicio: p.data_inicio }),
            ...(p.data_termino && { data_termino: p.data_termino }),
            ...(p.intervalo_tempo_manejo && { intervalo_tempo_manejo: p.intervalo_tempo_manejo }),
            ...(p.expira_anos && { expira_anos: p.expira_anos }),
            ...(p.nome && { nome: p.nome }),
            ...(p.nome_en && { nome_en: p.nome_en }),
            ...(p.id_propriedade && { id_propriedade: Number(p.id_propriedade) }),
            fotos: (p.fotos || []).map(f => ({
                src: f.src || f.url || f,
                alt: f.alt || `Foto do projeto ${p.descricao || ''}`.padEnd(10, '_'),
                type: f.type || 'image/jpeg'
            })),
        };

        return payload;
    };

    const updateProject = async (newProject) => {
        if (!newProject?.id) {
            const err = new Error('Projeto inválido: id ausente');
            console.error(err);
            throw err;
        }

        try {
            const before = projects.find(p => p.id === newProject.id);
            const payload = normalizeProjectForApi(newProject);

            // Manual token handling with forced refresh for reliability
            const token = await user?.getIdToken(true);
            const config = { headers: { Authorization: `Bearer ${token}` } };
            console.log(`[AdminContext] Updating project ${newProject.id} with forced token refresh.`);

            const response = await api.put(`/manejos/${newProject.id}`, payload, config);
            if (response.status === 200) {
                console.log('Projeto atualizado com sucesso na API.');

                // Audit Log
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PROJECT',
                    entityId: String(newProject.id),
                    before,
                    after: newProject,
                    user
                });

                await getProjects();
                return response;
            }
            const unexpected = new Error(`Resposta inesperada ao atualizar projeto: status ${response.status}`);
            console.warn(unexpected, response);
            throw unexpected;
        } catch (error) {
            console.error('ERROR: Error updating project:', error);
            if (error.response?.data) {
                console.error('Detalhes do erro:', error.response.data);
            }
            throw error;
        }
    }

    const createProject = async (newProject) => {
        try {
            const payload = normalizeProjectForApi(newProject);
            // Remove ID for creation allowing backend/DB to assign
            delete payload.id;

            // Manual token handling for reliability
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };

            const response = await api.post('/manejos', payload, config);
            if (response.status === 201 || response.status === 200) {
                console.log('Projeto criado com sucesso na API.');
                await recordAudit({
                    action: 'CREATE',
                    entity: 'PROJECT',
                    entityId: String(response.data.id),
                    before: null,
                    after: newProject,
                    user
                });
                await getProjects();
                return response.data;
            }
            const unexpected = new Error(`Resposta inesperada ao criar projeto: status ${response.status}`);
            console.warn(unexpected, response);
            throw unexpected;
        } catch (error) {
            console.error('ERROR: Error creating project:', error);
            throw error;
        }
    }

    const getProperties = async () => {

        try {
            const response = await api.get('/propriedades');
            if (response.status === 200) {
                setProperties(response.data);
            }
        } catch (error) {
            console.error("Error fetching properties:", error);
            // alert("Não foi possível carregar as propriedades. Tente novamente mais tarde.");
        }

    };

    const getStatuses = async () => {
        try {
            const response = await api.get('/manejos/states');
            if (response.status === 200) {
                setStatuses(response.data);
            }
        } catch (error) {
            console.error("Error fetching statuses:", error);
        }
    };

    const getInventoriesByPropertyId = async (propertyId) => {
        try {
            const response = await api.get(`/propriedades/${propertyId}/inventarios`);
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar inventários: status ${response.status}`);
                return null;
            }
        } catch (error) {
            console.error("Error fetching inventories by property ID:", error);
            return null;
        }
    }

    const getTreesByInventoryId = async (inventoryId, page = 1, pageSize = 100) => {
        try {
            const response = await api.get(`/inventarios/${inventoryId}/arvores`, {
                params: { page, pageSize }
            });
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar árvores: status ${response.status}`);
                return null;
            }
        } catch (error) {
            console.error("Error fetching trees by inventory ID:", error);
            return null;
        }
    }

    const getAllInventoryByPropertyId = async (propertyId, page = 1, pageSize = 10, options = {}) => {
        try {
            const { sortBy, sortOrder, filters } = options;
            const params = { page, pageSize };

            if (sortBy) params.sortBy = sortBy;
            if (sortOrder) params.sortOrder = sortOrder;

            if (filters) {
                if (filters.plate) params.plate = filters.plate;
                if (filters.specie) params.specie = filters.specie;
                if (filters.popularName) params.popularName = filters.popularName;
                if (filters.dapMin) params.dapMin = filters.dapMin;
                if (filters.dapMax) params.dapMax = filters.dapMax;
                if (filters.volumeMin) params.volumeMin = filters.volumeMin;
                if (filters.volumeMax) params.volumeMax = filters.volumeMax;
                if (filters.heightMin) params.heightMin = filters.heightMin;
                if (filters.heightMax) params.heightMax = filters.heightMax;
            }

            const response = await api.get(`/propriedades/${propertyId}/arvores`, {
                params
            });
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar inventário: status ${response.status}`);
                return null;
            }
        } catch (error) {
            console.error("Error fetching inventory by property ID:", error);
            return null;
        }
    }

    const createInventory = async (payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post('/inventarios', payload, config);
            if (response.status === 201 || response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao criar inventário: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating inventory:", error);
            return null;
        }
    }
    
    const updateInventoryVisibility = async (inventoryId, isPublic) => {
        try {
            const token = await user?.getIdToken(true);
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.patch(`/inventarios/${inventoryId}`, { is_public: isPublic }, config);
            if (response.status === 200) {
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error updating inventory visibility:", error);
            return null;
        }
    }

    const createTree = async (inventoryId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post(`/arvores`, payload, config);
            if (response.status === 201 || response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao criar árvore: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating tree:", error);
            return null;
        }
    }

    const updateTree = async (treeId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.put(`/arvores/${treeId}`, payload, config);
            if (response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao atualizar árvore: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error updating tree:", error);
            return null;
        }
    }

    // editar-arvore-inventario-com-status (3.1). Diferente das outras, devolvem `{ ok, status, data }` mesmo no erro:
    // a tela precisa do corpo de 409 e 422 (mensagem e campos) para mostrar o motivo sem perder o que foi digitado.
    const chamarArvore = async (metodo, url, corpo) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = metodo === 'get' ? await api.get(url, config) : await api.post(url, corpo, config);
            return { ok: true, status: response.status, data: response.data };
        } catch (error) {
            return { ok: false, status: error?.response?.status ?? 0, data: error?.response?.data ?? null };
        }
    };
    /** A árvore com `status`, `tipo` e `proximos_status` (cada um com os `campos` do passo). */
    const getTreeDetail = (treeId) => chamarArvore('get', `/arvores/${treeId}`);
    /** Muda o status: `{ de, para, motivo?, dados? }`. 409 STATUS_CHANGED = tela velha; 422 = dados do passo. */
    const changeTreeStatus = (treeId, payload) => chamarArvore('post', `/arvores/${treeId}/status`, payload);
    const getTreeStatusHistory = (treeId) => chamarArvore('get', `/arvores/${treeId}/status-history`);

    const deleteTree = async (treeId) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.delete(`/arvores/${treeId}`, config);
            if (response.status === 200) {
                return true;
            }
            console.warn(`Resposta inesperada ao deletar árvore: status ${response.status}`);
            return false;
        } catch (error) {
            console.error("Error deleting tree:", error);
            return false;
        }
    }

    const uploadTreePhoto = async (treeId, file) => {
        try {
            const formData = new FormData();
            formData.append('file', file);

            const token = await user?.getIdToken();
            const response = await api.post(`/arvores/${treeId}/photo_upload`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`
                },
            });

            if (response.status === 200 || response.status === 201) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao fazer upload de foto: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error uploading tree photo:", error);
            return null;
        }
    }

    const createTreePhoto = async (payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post('/arvorefotos', payload, config);
            if (response.status === 200 || response.status === 201) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao registrar foto: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating tree photo record:", error);
            return null;
        }
    }

    const getTreePhotos = async (treeId) => {
        try {
            const response = await api.get(`/arvores/${treeId}/photos`);
            if (response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao buscar fotos da arvore: status ${response.status}`);
            return [];
        } catch (error) {
            console.error("Error fetching tree photos:", error);
            return [];
        }
    }

    const getTreeHistory = async (treeId) => {
        try {
            const response = await api.get(`/arvores/${treeId}/blockchain-history`);
            if (response.status === 200) {
                return Array.isArray(response.data) ? response.data : (response.data?.data || []);
            }
            console.warn(`Resposta inesperada ao buscar histórico da árvore: status ${response.status}`);
            return [];
        } catch (error) {
            console.error("Error fetching tree history:", error);
            return [];
        }
    }

    // ==================== PROPERTY PHOTO MANAGEMENT ====================

    const uploadPropertyPhoto = async (propertyId, file) => {
        try {
            const formData = new FormData();
            formData.append('file', file);

            const token = await user?.getIdToken();
            const response = await api.post(`/medias/upload`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`
                },
            });

            if (response.status === 200 || response.status === 201) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao fazer upload de foto da propriedade: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error uploading property photo:", error);
            return null;
        }
    }

    const createPropertyPhoto = async (payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post('/lugarfotos', payload, config);
            if (response.status === 200 || response.status === 201 || response.status === 208) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao registrar foto da propriedade: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating property photo record:", error);
            return null;
        }
    }

    const getProducts = async () => {
        try {
            const response = await api.get('/produtos');
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar produtos: status ${response.status}`);
                return [];
            }
        } catch (error) {
            console.error("Error fetching products:", error);
            return [];
        }
    };

    // ==================== REWARDS (PRODUTOS) MANAGEMENT ====================

    const getRewardsByManejoId = async (manejoId) => {
        try {
            const response = await api.get(`/manejos/${manejoId}/produtos?lang=pt`);
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar recompensas: status ${response.status}`);
                return null;
            }
        } catch (error) {
            console.error("Error fetching rewards by manejo ID:", error);
            return null;
        }
    }

    const getRewardById = async (manejoId, productId) => {
        try {
            const response = await api.get(`/manejos/${manejoId}/produtos/${productId}?lang=pt`);
            if (response.status === 200) {
                return response.data;
            } else {
                console.warn(`Resposta inesperada ao buscar recompensa: status ${response.status}`);
                return null;
            }
        } catch (error) {
            console.error("Error fetching reward by ID:", error);
            return null;
        }
    }

    const createReward = async (manejoId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post(`/manejos/${manejoId}/produtos`, payload, config);
            if (response.status === 201 || response.status === 200) {
                await recordAudit({
                    action: 'CREATE',
                    entity: 'REWARD',
                    entityId: String(response.data.id || 'new'), // Entity ID might be in response
                    before: null,
                    after: { ...payload, manejoId },
                    user
                });
                return response.data;
            }
            console.warn(`Resposta inesperada ao criar recompensa: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating reward:", error);
            return null;
        }
    }

    const updateReward = async (manejoId, productId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            // We don't easily have 'before' state here without fetching it first
            // or passing it. For now, let's use the payload as 'after'
            const response = await api.put(`/manejos/${manejoId}/produtos/${productId}`, payload, config);
            if (response.status === 200) {
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'REWARD',
                    entityId: String(productId),
                    before: null, // Would need fetching
                    after: { ...payload, manejoId, productId },
                    user
                });
                return response.data;
            }
            console.warn(`Resposta inesperada ao atualizar recompensa: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error updating reward:", error);
            return null;
        }
    }

    const deleteReward = async (manejoId, productId) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.delete(`/manejos/${manejoId}/produtos/${productId}`, config);
            if (response.status === 200 || response.status === 204) {
                await recordAudit({
                    action: 'DELETE',
                    entity: 'REWARD',
                    entityId: String(productId),
                    before: { manejoId, productId },
                    after: null,
                    user
                });
                return true;
            }
            console.warn(`Resposta inesperada ao deletar recompensa: status ${response.status}`);
            return false;
        } catch (error) {
            console.error("Error deleting reward:", error);
            return false;
        }
    }

    // ==================== PHYSICAL PIECES MANAGEMENT ====================

    const getPhysicalPieces = async () => {
        try {
            const response = await api.get('/admin/pecas');
            if (response.status === 200) {
                // Endpoint is paginated: { total, page, pageSize, items }
                if (Array.isArray(response.data)) return response.data;
                return response.data?.items || [];
            }
            return [];
        } catch (error) {
            console.error("Error fetching physical pieces:", error);
            return [];
        }
    }

    const getPhysicalPiece = async (pieceId) => {
        try {
            const response = await api.get(`/admin/pecas/${pieceId}`);
            if (response.status === 200) {
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error fetching physical piece:", error);
            return null;
        }
    }

    const updatePhysicalPiece = async (pieceId, patch) => {
        try {
            const response = await api.patch(`/admin/pecas/${pieceId}`, patch);
            if (response.status === 200) {
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PHYSICAL_PIECE',
                    entityId: String(pieceId),
                    before: null,
                    after: { pieceId, ...patch },
                    user
                });
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error updating physical piece:", error);
            return null;
        }
    }

    const createPhysicalPiece = async (payload) => {
        try {
            const response = await api.post('/admin/pecas', payload);
            if (response.status === 201) {
                await recordAudit({
                    action: 'CREATE',
                    entity: 'PHYSICAL_PIECE',
                    entityId: String(response.data.id),
                    before: null,
                    after: response.data,
                    user
                });
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error creating physical piece:", error);
            return null;
        }
    }

    const attributePhysicalPiece = async (pieceId, idCompra) => {
        try {
            const response = await api.post(`/admin/pecas/${pieceId}/atribuir`, { id_compra: idCompra });
            if (response.status === 200) {
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PHYSICAL_PIECE',
                    entityId: String(pieceId),
                    before: null,
                    after: { pieceId, idCompra, action: 'atribuir' },
                    user
                });
                return true;
            }
            return false;
        } catch (error) {
            console.error("Error attributing physical piece:", error);
            return false;
        }
    }

    /** Lists reward purchases of a user for the attribution modal. */
    const getUserPurchases = async (userId, email) => {
        try {
            const response = await api.get(`/admin/users/${userId}/purchases`, {
                params: email ? { email } : {}
            });
            if (response.status === 200 && Array.isArray(response.data)) {
                return response.data;
            }
            return [];
        } catch (error) {
            console.error("Error fetching user purchases:", error);
            return [];
        }
    }

    const getUsers = async (limit = 1000) => {
        try {
            const token = await user?.getIdToken();
            const config = {
                headers: { Authorization: `Bearer ${token}` },
                params: { page: 1, limit }
            };
            const response = await api.get('/admin/users', config);
            if (response.status === 200) {
                return response.data;
            }
            return { users: [], total: 0 };
        } catch (error) {
            console.error("Error fetching users:", error);
            return { users: [], total: 0 };
        }
    }


    // ==================== DOCS MANAGEMENT ====================

    const getDocsByManejoId = async (manejoId) => {
        try {
            const response = await api.get(`/manejos/${manejoId}/docs`);
            if (response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao buscar documentos: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error fetching docs by manejo ID:", error);
            return null;
        }
    }

    const createDoc = async (manejoId, payload) => {
        try {
            // If payload has a file, use FormData
            let data = payload;
            let headers = {};

            const token = await user?.getIdToken();
            if (payload instanceof FormData) {
                data = payload;
                headers = {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`
                };
            } else {
                headers = { Authorization: `Bearer ${token}` };
            }

            const response = await api.post(`/manejos/${manejoId}/docs`, data, { headers });
            if (response.status === 201 || response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao criar documento: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating doc:", error);
            return null;
        }
    }

    const deleteDoc = async (manejoId, docId) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.delete(`/manejos/${manejoId}/docs/${docId}`, config);
            if (response.status === 200 || response.status === 204) {
                return true;
            }
            console.warn(`Resposta inesperada ao deletar documento: status ${response.status}`);
            return false;
        } catch (error) {
            console.error("Error deleting doc:", error);
            return false;
        }
    }

    // ==================== INCIDENTS MANAGEMENT ====================

    const getIncidentsByManejoId = async (manejoId) => {
        try {
            const response = await api.get(`/manejos/${manejoId}/incidents`);
            if (response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao buscar incidentes: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error fetching incidents by manejo ID:", error);
            return null;
        }
    }

    const createIncident = async (manejoId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post(`/manejos/${manejoId}/incidents`, payload, config);
            if (response.status === 201 || response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao criar incidente: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error creating incident:", error);
            return null;
        }
    }

    const updateIncident = async (manejoId, incidentId, payload) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.put(`/manejos/${manejoId}/incidents/${incidentId}`, payload, config);
            if (response.status === 200) {
                return response.data;
            }
            console.warn(`Resposta inesperada ao atualizar incidente: status ${response.status}`);
            return null;
        } catch (error) {
            console.error("Error updating incident:", error);
            return null;
        }
    }

    const deleteIncident = async (manejoId, incidentId) => {
        try {
            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.delete(`/manejos/${manejoId}/incidents/${incidentId}`, config);
            if (response.status === 200 || response.status === 204) {
                return true;
            }
            console.warn(`Resposta inesperada ao deletar incidente: status ${response.status}`);
            return false;
        } catch (error) {
            console.error("Error deleting incident:", error);
            return false;
        }
    }

    // ==================== REGRAS DE NEGÓCIO - PROJETOS ====================

    /**
     * Salvar projeto (criar ou atualizar)
     */
    const handleSaveProject = async (projectData) => {
        try {
            if (editingProject) {
                // Atualização via API para projeto existente
                await updateProject(projectData);
            } else {
                // Criação de novo projeto via API
                await createProject(projectData);
            }
            setOpenCadastro(false);
            setEditingProject(null);
        } catch (error) {
            console.error('ERROR: Error saving project:', error);
            // Re-throw so the UI can handle the error display
            throw error;
        }
    };

    /**
     * Abrir modal de edição de projeto
     */
    const handleEditProject = (project) => {
        setEditingProject(project);
        setOpenCadastro(true);
    };

    /**
     * Deletar projeto
     */
    const handleDeleteProject = async (projectId) => {
        if (window.confirm('Tem certeza que deseja deletar este projeto?')) {
            const before = projects.find(p => p.id === projectId);

            // Logically we should call an API here, but current code only updates local state
            // Let's record the audit anyway
            await recordAudit({
                action: 'DELETE',
                entity: 'PROJECT',
                entityId: String(projectId),
                before,
                after: null,
                user
            });

            setProjects(prev => prev.filter(p => p.id !== projectId));
        }
    };

    /**
     * Abrir modal para novo projeto
     */
    const handleOpenNewProject = () => {
        setEditingProject(null);
        setOpenCadastro(true);
    };

    /**
     * Fechar modal de cadastro
     */
    const handleCloseCadastro = () => {
        setOpenCadastro(false);
        setEditingProject(null);
    };

    // ==================== REGRAS DE NEGÓCIO - PROPRIEDADES ====================

    /**
     * Adicionar nova propriedade
     */
    const handleAddProperty = async (property) => {
        try {
            // Normalizar dados para envio à API
            const payload = {
                name: property.name || property.descricao || 'Sem Nome',
                address: property.address || 'Endereço não informado',
                area_he: Number(property.area || property.area_he || 0),
                longitude: Number(property.longitude || property.lng || -60.0),
                latitude: Number(property.latitude || property.lat || -3.0),
                id_municipality: Number(property.id_municipality || 1),
                aquisition_year: Number(property.aquisition_year || new Date().getFullYear()),
                info: property.info || property.descricao || 'Sem informações adicionais',
                image_internal_path: property.image_internal_path || '/default/property.jpg',
                user_id: user?.uid || property.user_id || 'unknown'
            };

            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post('/propriedades', payload, config);

            if (response.status === 200 || response.status === 201) {
                const newProperty = {
                    id: response.data.id,
                    ...payload
                };

                await recordAudit({
                    action: 'CREATE',
                    entity: 'PROPERTY',
                    entityId: String(response.data.id),
                    before: null,
                    after: newProperty,
                    user
                });

                setProperties(prev => [newProperty, ...prev]);
                return newProperty;
            }
        } catch (error) {
            console.error('ERROR: Error creating property:', error);
            throw error;
        }
    };

    /**
     * Atualizar propriedade existente
     */
    const handleUpdateProperty = async (property) => {
        try {
            if (!property?.id) {
                throw new Error('ID da propriedade é obrigatório para atualização');
            }

            const before = properties.find(p => p.id === property.id);

            // Normalizar dados para envio à API
            const payload = {
                name: property.name || property.descricao || 'Sem Nome',
                address: property.address || 'Endereço não informado',
                area_he: Number(property.area || property.area_he || 0),
                longitude: Number(property.longitude || property.lng || -60.0),
                latitude: Number(property.latitude || property.lat || -3.0),
                id_municipality: Number(property.id_municipality || 1),
                aquisition_year: Number(property.aquisition_year || new Date().getFullYear()),
                info: property.info || property.descricao || 'Sem informações adicionais',
                image_internal_path: property.image_internal_path || '/default/property.jpg'
            };

            const token = await user?.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.put(`/propriedades/${property.id}`, payload, config);

            if (response.status === 200) {
                const updatedProperty = {
                    id: property.id,
                    ...payload
                };

                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PROPERTY',
                    entityId: String(property.id),
                    before,
                    after: updatedProperty,
                    user
                });

                setProperties(prev => prev.map(p => p.id === property.id ? updatedProperty : p));
                return updatedProperty;
            }
        } catch (error) {
            console.error('ERROR: Error updating property:', error);
            throw error;
        }
    };

    /**
     * Deletar propriedade
     */
    const handleDeleteProperty = async (propertyId) => {
        if (window.confirm('Tem certeza que deseja deletar esta propriedade?')) {
            try {
                const before = properties.find(p => p.id === propertyId);

                const token = await user?.getIdToken();
                const config = { headers: { Authorization: `Bearer ${token}` } };
                const response = await api.delete(`/propriedades/${propertyId}`, config);

                if (response.status === 200) {
                    await recordAudit({
                        action: 'DELETE',
                        entity: 'PROPERTY',
                        entityId: String(propertyId),
                        before,
                        after: null,
                        user
                    });

                    setProperties(prev => prev.filter(p => p.id !== propertyId));
                    return true;
                }
            } catch (error) {
                console.error('ERROR: Error deleting property:', error);
                throw error;
            }
        }
        return false;
    };

    // ==================== REGRAS DE NEGÓCIO - NECROMASSA ====================

    /**
     * Adicionar nova solicitação de necromassa
     */
    const handleAddNecromassa = async (request) => {
        const newRequest = {
            ...request,
            id: `NECRO-${Math.floor(Math.random() * 1000)}`,
            data: new Date().toISOString().split('T')[0],
            origem: "WhatsApp"
        };

        await recordAudit({
            action: 'CREATE',
            entity: 'NECROMASSA',
            entityId: newRequest.id,
            before: null,
            after: newRequest,
            user
        });

        setNecromassaRequests(prev => [newRequest, ...prev]);
    };

    /**
     * Atualizar status de solicitação de necromassa
     */
    const handleUpdateNecromassaStatus = async (requestId, newStatus) => {
        const before = necromassaRequests.find(req => req.id === requestId);
        const after = { ...before, status: newStatus };

        await recordAudit({
            action: 'UPDATE',
            entity: 'NECROMASSA',
            entityId: requestId,
            before,
            after,
            user
        });

        setNecromassaRequests(prev =>
            prev.map(req => req.id === requestId ? { ...req, status: newStatus } : req)
        );
    };

    /**
     * Deletar solicitação de necromassa
     */
    const handleDeleteNecromassa = async (requestId) => {
        if (window.confirm('Tem certeza que deseja deletar esta solicitação?')) {
            const before = necromassaRequests.find(req => req.id === requestId);

            await recordAudit({
                action: 'DELETE',
                entity: 'NECROMASSA',
                entityId: requestId,
                before,
                after: null,
                user
            });

            setNecromassaRequests(prev => prev.filter(req => req.id !== requestId));
        }
    };

    const registerManualPurchase = async (payload) => {
        try {
            const token = await user?.getIdToken(true);
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.post('/admin/pagamentos/register', payload, config);
            if (response.status === 201 || response.status === 200) {
                await recordAudit({
                    action: 'CREATE',
                    entity: 'PURCHASE',
                    entityId: String(response.data.data?.id || 'manual'),
                    before: null,
                    after: payload,
                    user
                });
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error registering manual purchase:", error);
            throw error;
        }
    };

    const updatePurchase = async (purchaseId, payload) => {
        try {
            const token = await user?.getIdToken(true);
            const config = { headers: { Authorization: `Bearer ${token}` } };
            const response = await api.put(`/admin/pagamentos/${purchaseId}`, payload, config);
            if (response.status === 200) {
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PURCHASE',
                    entityId: String(purchaseId),
                    before: null,
                    after: payload,
                    user
                });
                return response.data;
            }
            return null;
        } catch (error) {
            console.error("Error updating purchase:", error);
            throw error;
        }
    };

    // ==================== REGRAS DE NEGÓCIO - NAVEGAÇÃO ====================

    /**
     * Alternar menu mobile
     */
    const handleDrawerToggle = () => {
        setMobileOpen(!mobileOpen);
    };

    // ==================== REGRAS DE NEGÓCIO - FILTROS E BUSCA ====================

    /**
     * Filtrar projetos por termo de busca e status
     */
    const getFilteredProjects = () => {
        return projects.filter(project => {
            const searchLower = searchTerm.toLowerCase();
            const matchesSearch =
                (project.descricao?.toLowerCase().includes(searchLower) || false) ||
                (project.municipio?.toLowerCase().includes(searchLower) || false) ||
                (project.estado?.toLowerCase().includes(searchLower) || false);
            const matchesStatus = filterStatus === "Todos" ? true : project.desc_status === filterStatus;
            return matchesSearch && matchesStatus;
        });
    };

    /**
     * Calcular estatísticas do dashboard
     */
    const getDashboardStats = () => {
        const totalArea = projects.reduce((sum, p) => sum + parseFloat(p.tamanho || 0), 0);
        const totalInvestimento = projects.reduce((sum, p) => sum + parseFloat(p.custo_operacional || 0), 0);
        const pendentes = projects.filter(p => p.desc_status === 'Em breve').length;
        const aprovados = projects.filter(p => p.desc_status === 'Ativo').length;

        return {
            area: totalArea,
            investimento: totalInvestimento,
            pendentes,
            aprovados
        };
    };

    useEffect(() => {
        if (user) {
            getProjects();
            getProperties();
            getStatuses();
        }
    }, [user]);

    // ==================== VALOR DO CONTEXTO ====================
    const value = {
        // Estados
        mobileOpen,
        projects,
        properties,
        statuses,
        necromassaRequests,
        sponsors,
        openCadastro,
        editingProject,
        selectedProject,
        searchTerm,
        filterStatus,
        urlMidiasFiles,

        // Setters (para casos específicos)
        setMobileOpen,
        setSelectedProject,
        setSearchTerm,
        setFilterStatus,
        setOpenCadastro,

        // Regras de Negócio - Projetos
        handleSaveProject,
        handleEditProject,
        handleDeleteProject,
        handleOpenNewProject,
        handleCloseCadastro,
        updateProject,

        // Regras de Negócio - Propriedades
        handleAddProperty,
        handleUpdateProperty,
        handleDeleteProperty,

        // Regras de Negócio - Necromassa
        handleAddNecromassa,
        handleUpdateNecromassaStatus,
        handleDeleteNecromassa,

        // Regras de Negócio - Navegação
        handleDrawerToggle,

        // Regras de Negócio - Utilitários
        getFilteredProjects,
        getDashboardStats,
        getAllInventoryByPropertyId,
        getInventoriesByPropertyId,
        updateInventoryVisibility,
        getTreesByInventoryId,
        createInventory,
        createTree,
        updateTree,
        getTreeDetail,
        changeTreeStatus,
        getTreeStatusHistory,
        deleteTree,
        uploadTreePhoto,
        createTreePhoto,
        uploadPropertyPhoto,
        createPropertyPhoto,
        getTreePhotos,
        getTreeHistory,

        // Regras de Negócio - Rewards
        getProducts,
        getRewardsByManejoId,
        getRewardById,
        createReward,
        updateReward,
        deleteReward,

        // Regras de Negócio - Docs
        getDocsByManejoId,
        createDoc,
        deleteDoc,

        // Regras de Negócio - Incidents
        getIncidentsByManejoId,
        createIncident,
        updateIncident,
        deleteIncident,

        // Regras de Negócio - Pagamentos
        registerManualPurchase,
        updatePurchase,

        // Regras de Negócio - Peças Físicas (Recompensas)
        getPhysicalPieces,
        getPhysicalPiece,
        createPhysicalPiece,
        updatePhysicalPiece,
        attributePhysicalPiece,
        getUserPurchases,
        getUsers,
        getProperties,
    };

    return (
        <AdminContext.Provider value={value}>
            {children}
        </AdminContext.Provider>
    );
};
