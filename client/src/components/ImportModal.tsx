import React, { useEffect, useState } from 'react';
import { Upload, X, FileText } from 'lucide-react';
import { TemplateInfo } from '../types';

interface ImportModalProps {
  open: boolean;
  templates: TemplateInfo[];
  onClose: () => void;
  onImport: (payload: {
    folder: string;
    templateId: string;
    extraTags: string[];
    files: Array<{ name: string; content: string }>;
  }) => Promise<void>;
}

export const ImportModal: React.FC<ImportModalProps> = ({ open, templates, onClose, onImport }) => {
  const [selectedFiles, setSelectedFiles] = useState<Array<{ name: string; content: string }>>([]);
  const [templateId, setTemplateId] = useState<string>('character');
  const [folder, setFolder] = useState<string>('Personagens');
  const [tagsInput, setTagsInput] = useState<string>('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedFiles([]);
      setTemplateId('character');
      setFolder('Personagens');
      setTagsInput('');
      setImporting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loaded: Array<{ name: string; content: string }> = [];
    for (const file of Array.from(fileList)) {
      const content = await file.text();
      loaded.push({ name: file.name, content });
    }
    setSelectedFiles(loaded);
  };

  const handleSelectTemplate = (tpl: TemplateInfo) => {
    setTemplateId(tpl.id);
    setFolder(tpl.defaultFolder);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) return;
    setImporting(true);
    try {
      const extraTags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      await onImport({
        folder: folder.trim().replace(/^\/+|\/+$/g, ''),
        templateId,
        extraTags,
        files: selectedFiles,
      });
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Importar Arquivos Existentes</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-field">
              <label>Arquivos (.md ou .txt)</label>
              <label className="upload-dropzone">
                <Upload size={20} color="#8b7cf6" />
                <span>
                  {selectedFiles.length === 0
                    ? 'Clique para escolher um ou mais arquivos do seu computador'
                    : `${selectedFiles.length} arquivo(s) selecionado(s)`}
                </span>
                <input
                  type="file"
                  accept=".md,.markdown,.txt"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                />
              </label>

              {selectedFiles.length > 0 && (
                <div className="imported-file-list">
                  {selectedFiles.map((f) => (
                    <span key={f.name} className="tag-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <FileText size={11} /> {f.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="form-field">
              <label>Tipo de Documento (adiciona cabeçalho padrão entre --- se não existir)</label>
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-field">
                <label>Pasta de destino</label>
                <input
                  className="text-input"
                  placeholder="Ex: Personagens (vazio = raiz)"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label>Tags extras (entre os ---, separadas por vírgula)</label>
                <input
                  className="text-input"
                  placeholder="Ex: campanha, importante"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="icon-btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="icon-btn primary" disabled={selectedFiles.length === 0 || importing}>
              {importing ? 'Importando...' : 'Importar Arquivos'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
