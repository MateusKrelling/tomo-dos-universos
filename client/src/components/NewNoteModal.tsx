import React, { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { TemplateInfo } from '../types';

interface NewNoteModalProps {
  open: boolean;
  templates: TemplateInfo[];
  initialFolder: string;
  onClose: () => void;
  onCreate: (title: string, folder: string, templateId: string) => void;
}

export const NewNoteModal: React.FC<NewNoteModalProps> = ({
  open,
  templates,
  initialFolder,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState(initialFolder);
  const [templateId, setTemplateId] = useState('blank');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setFolder(initialFolder);
      setTemplateId('blank');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, initialFolder]);

  if (!open) return null;

  const handleSelectTemplate = (tpl: TemplateInfo) => {
    setTemplateId(tpl.id);
    if (!initialFolder && tpl.defaultFolder) {
      setFolder(tpl.defaultFolder);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate(title.trim(), folder.trim().replace(/^\/+|\/+$/g, ''), templateId);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Nova Nota</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-field">
              <label>Título da nota</label>
              <input
                ref={inputRef}
                className="text-input"
                placeholder="Ex: Capitão Kael, Torre de Obsidiana, Sessão 02..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label>Pasta (opcional, use / para subpastas)</label>
              <input
                className="text-input"
                placeholder="Ex: Personagens ou Locais/Norte (vazio = raiz)"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>Template rápido</label>
              <div className="template-grid">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`template-card ${templateId === tpl.id ? 'selected' : ''}`}
                    onClick={() => handleSelectTemplate(tpl)}
                  >
                    <div className="template-card-name">{tpl.name}</div>
                    <div className="template-card-desc">{tpl.description}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="icon-btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="icon-btn primary">
              Criar Nota
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
