import api from './api';

export const getConversations = () => api.get('/messages/conversations');
export const getMessages = (userId, params = {}) => api.get(`/messages/${userId}`, { params });
export const sendMessage = (data) => api.post('/messages', data);
