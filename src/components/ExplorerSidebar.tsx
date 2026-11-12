import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  FileCode,
  FileImage,
  FileText,
  FilePlus,
  FolderPlus,
  Upload,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Files,
  Trash2,
  Edit2,
  Copy,
  Download,
  AlertTriangle,
  X,
  Check,
  ChevronsUpDown,
  Plus,
} from 'lucide-react';
import { Project, ProjectFile, LanguageMode, formatBytes } from '../types/editor';
import {
  normalizePath,
  getParentPath,
  getBaseName,
  isImageFile,
  findFileByPath,
} from '../utils/pathUtils';
import { findReferencesToImage } from '../utils/previewRewriter';
import { AutocompleteSuggestion } from '../utils/autocompleteEngine';
import { LeftSuggestionsPanel } from './LeftSuggestionsPanel';

interface ExplorerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProjectZip: () => void;
  files: ProjectFile[];
  activeFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onCreateFile: (path: string, kind: 'text' | 'image', initialContent?: string, blob?: Blob) => void;
  onRenameFile: (fileId: string, newPath: string) => void;
  onDeleteFile: (fileId: string) => void;
  onDuplicateFile: (fileId: string) => void;
  onMoveFile: (fileId: string, targetFolderPath: string) => void;
  onUploadFiles: (fileList: FileList, targetFolder?: string) => void;
  width: number;
  onWidthChange: (newWidth: number) => void;
  // Suggestions tab props
  suggestions: AutocompleteSuggestion[];
  onSelectSuggestion: (suggestion: AutocompleteSuggestion) => void;
  activeLanguage: LanguageMode;
  isDark: boolean;
}

// Tree node definition for folders and files
interface TreeNode {
  name: string;
  path: string; // folder path or file path
  isFolder: boolean;
  file?: ProjectFile;
  children: TreeNode[];
}

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
  isOpen,
  onClose,
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onExportProjectZip,
  files,
  activeFileId,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onDuplicateFile,
  onMoveFile,
  onUploadFiles,
  width,
  onWidthChange,
  suggestions,
  onSelectSuggestion,
  activeLanguage,
  isDark,
}) => {
  const [activeTab, setActiveTab] = useState<'files' | 'suggestions'>('files');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['']));
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [projectActionModal, setProjectActionModal] = useState<{
    type: 'create' | 'rename' | 'delete';
    projectId?: string;
    initialValue?: string;
  } | null>(null);
  const [modalInputValue, setModalInputValue] = useState('');

  // Inline creation / rename state
  const [inlineAction, setInlineAction] = useState<{
    type: 'newFile' | 'newFolder' | 'rename';
    parentFolder: string;
    fileId?: string;
    initialName?: string;
  } | null>(null);
  const [inlineValue, setInlineValue] = useState('');

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: TreeNode;
  } | null>(null);

  // Delete file confirmation modal with reference check
  const [deleteConfirm, setDeleteConfirm] = useState<{
    file: ProjectFile;
    references: string[];
  } | null>(null);

  // Drag and drop state
  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);

  // Hidden file upload input
  const fileInputRef = useRef<HTMLInputElement>(null);
  const targetUploadFolderRef = useRef<string>('');
  const isResizingRef = useRef(false);
  const longPressTimerRef = useRef<any>(null);

  // Build tree from files
  const fileTree = useMemo(() => {
    const root: TreeNode = { name: '', path: '', isFolder: true, children: [] };

    // Sort files alphabetically with folders first
    const sortedFiles = [...files].sort((a, b) => (a.path || a.name).localeCompare(b.path || b.name));

    for (const file of sortedFiles) {
      const fullPath = normalizePath(file.path || file.name);
      const segments = fullPath.split('/');
      let current = root;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const isLast = i === segments.length - 1;
        const currentPath = segments.slice(0, i + 1).join('/');

        if (isLast) {
          // File node
          current.children.push({
            name: seg,
            path: currentPath,
            isFolder: false,
            file,
            children: [],
          });
        } else {
          // Folder node
          let folderNode = current.children.find((c) => c.isFolder && c.name === seg);
          if (!folderNode) {
            folderNode = {
              name: seg,
              path: currentPath,
              isFolder: true,
              children: [],
            };
            current.children.push(folderNode);
          }
          current = folderNode;
        }
      }
    }

    // Sort children: folders first, then files
    const sortChildren = (node: TreeNode) => {
      node.children.sort((a, b) => {
        if (a.isFolder === b.isFolder) {
          return a.name.localeCompare(b.name);
        }
        return a.isFolder ? -1 : 1;
      });
      node.children.forEach(sortChildren);
    };

    sortChildren(root);
    return root;
  }, [files]);

  // Expand parents of active file automatically
  useEffect(() => {
    if (!activeFileId) return;
    const activeFile = files.find((f) => f.id === activeFileId);
    if (!activeFile) return;

    const path = normalizePath(activeFile.path || activeFile.name);
    const segments = path.split('/');
    if (segments.length > 1) {
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        let acc = '';
        for (let i = 0; i < segments.length - 1; i++) {
          acc = acc ? `${acc}/${segments[i]}` : segments[i];
          next.add(acc);
        }
        return next;
      });
    }
  }, [activeFileId, files]);

  // Handle resizing drag
  const handleResizeStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvent: MouseEvent | TouchEvent) => {
      if (!isResizingRef.current) return;
      const clientX =
        'touches' in moveEvent ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const newWidth = Math.min(Math.max(clientX, 180), 420);
      onWidthChange(newWidth);
    };

    const onEnd = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  };

  // Close context menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      setContextMenu(null);
      setIsProjectDropdownOpen(false);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const collapseAllFolders = () => {
    setExpandedFolders(new Set());
  };

  const expandAllFolders = () => {
    const all = new Set<string>();
    const collect = (node: TreeNode) => {
      if (node.isFolder && node.path) all.add(node.path);
      node.children.forEach(collect);
    };
    collect(fileTree);
    setExpandedFolders(all);
  };

  // Trigger inline creation
  const startCreateFile = (parentFolder = '') => {
    if (parentFolder) {
      setExpandedFolders((prev) => new Set(prev).add(parentFolder));
    }
    setInlineAction({ type: 'newFile', parentFolder });
    setInlineValue('');
  };

  const startCreateFolder = (parentFolder = '') => {
    if (parentFolder) {
      setExpandedFolders((prev) => new Set(prev).add(parentFolder));
    }
    setInlineAction({ type: 'newFolder', parentFolder });
    setInlineValue('');
  };

  const startRename = (node: TreeNode) => {
    if (!node.file) return;
    setInlineAction({
      type: 'rename',
      parentFolder: getParentPath(node.path),
      fileId: node.file.id,
      initialName: node.name,
    });
    setInlineValue(node.name);
  };

  const handleInlineSubmit = () => {
    if (!inlineAction) return;
    const cleanName = inlineValue.trim();
    if (!cleanName) {
      setInlineAction(null);
      return;
    }

    if (inlineAction.type === 'newFile') {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      const isImg = isImageFile(cleanName);
      onCreateFile(targetPath, isImg ? 'image' : 'text');
    } else if (inlineAction.type === 'newFolder') {
      // Create empty placeholder file inside folder so git/IndexedDB keeps it
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}/.keep`
        : `${cleanName}/.keep`;
      onCreateFile(targetPath, 'text', '');
    } else if (inlineAction.type === 'rename' && inlineAction.fileId) {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      onRenameFile(inlineAction.fileId, targetPath);
    }

    setInlineAction(null);
    setInlineValue('');
  };

  const handleDeleteWithConfirm = (file: ProjectFile) => {
    const refs = findReferencesToImage(file, files);
    setDeleteConfirm({ file, references: refs });
  };

  // Context menu handling
  const handleContextMenu = (e: React.MouseEvent, node: TreeNode) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 180),
      y: Math.min(e.clientY, window.innerHeight - 220),
      node,
    });
  };

  // Touch long press for context menu
  const handleTouchStart = (e: React.TouchEvent, node: TreeNode) => {
    const touch = e.touches[0];
    longPressTimerRef.current = setTimeout(() => {
      setContextMenu({
        x: Math.min(touch.clientX, window.innerWidth - 180),
        y: Math.min(touch.clientY, window.innerHeight - 220),
        node,
      });
    }, 550);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Drag and drop file movement
  const handleDragStart = (e: React.DragEvent, fileId: string) => {
    e.dataTransfer.setData('text/plain', fileId);
    setDraggedFileId(fileId);
  };

  const handleDropOnFolder = (e: React.DragEvent, targetFolderPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    const fileId = e.dataTransfer.getData('text/plain') || draggedFileId;
    if (fileId) {
      onMoveFile(fileId, targetFolderPath);
    }
    setDraggedFileId(null);
    setDragOverFolder(null);
  };

  // File type icon getter
  const getFileIcon = (fileName: string, isImage?: boolean) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (isImage || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'ico'].includes(ext || '')) {
      return <FileImage className="w-4 h-4 text-emerald-400 shrink-0" />;
    }
    if (ext === 'svg') {
      return <FileCode className="w-4 h-4 text-cyan-400 shrink-0" />;
    }
    if (ext === 'html') {
      return <FileCode className="w-4 h-4 text-orange-400 shrink-0" />;
    }
    if (ext === 'css') {
      return <FileCode className="w-4 h-4 text-sky-400 shrink-0" />;
    }
    if (['js', 'jsx', 'ts', 'tsx'].includes(ext || '')) {
      return <FileCode className="w-4 h-4 text-amber-400 shrink-0" />;
    }
    if (ext === 'json') {
      return <FileCode className="w-4 h-4 text-yellow-300 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  // Render tree node recursively
  const renderTreeNode = (node: TreeNode, depth: number) => {
    if (node.name === '.keep') return null; // hide folder keep markers

    if (node.isFolder) {
      const isExpanded = expandedFolders.has(node.path);
      const isTarget = dragOverFolder === node.path;

      return (
        <div key={node.path || 'root'} className="select-none">
          {node.path !== '' && (
            <div
              className={`group flex items-center justify-between py-1 px-1.5 rounded-md cursor-pointer transition text-xs ${
                isTarget
                  ? 'bg-sky-500/30 text-sky-200'
                  : isDark
                  ? 'hover:bg-slate-800/80 text-slate-300 hover:text-white'
                  : 'hover:bg-slate-200 text-slate-700 hover:text-black'
              }`}
              style={{ paddingLeft: `${Math.max(depth * 12, 6)}px` }}
              onClick={() => toggleFolder(node.path)}
              onContextMenu={(e) => handleContextMenu(e, node)}
              onTouchStart={(e) => handleTouchStart(e, node)}
              onTouchEnd={handleTouchEnd}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverFolder(node.path);
              }}
              onDragLeave={() => setDragOverFolder(null)}
              onDrop={(e) => handleDropOnFolder(e, node.path)}
            >
              <div className="flex items-center gap-1.5 overflow-hidden">
                <span className="text-slate-400">
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </span>
                {isExpanded ? (
                  <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="font-medium truncate">{node.name}</span>
              </div>

              {/* Folder quick actions */}
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    startCreateFile(node.path);
                  }}
                  className="p-1 hover:bg-slate-700/60 rounded text-slate-400 hover:text-white"
                  title="New file in this folder"
                >
                  <FilePlus className="w-3 h-3" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    targetUploadFolderRef.current = node.path;
                    fileInputRef.current?.click();
                  }}
                  className="p-1 hover:bg-slate-700/60 rounded text-slate-400 hover:text-white"
                  title="Upload here"
                >
                  <Upload className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Children nodes if expanded */}
          {(isExpanded || node.path === '') && (
            <div>
              {/* Inline input if creating file/folder inside this folder */}
              {inlineAction && inlineAction.parentFolder === node.path && (
                <div
                  className="flex items-center gap-1 px-1.5 py-1 text-xs"
                  style={{ paddingLeft: `${(depth + 1) * 12}px` }}
                >
                  {inlineAction.type === 'newFolder' ? (
                    <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <FileCode className="w-4 h-4 text-cyan-400 shrink-0" />
                  )}
                  <input
                    type="text"
                    autoFocus
                    value={inlineValue}
                    onChange={(e) => setInlineValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleInlineSubmit();
                      if (e.key === 'Escape') setInlineAction(null);
                    }}
                    onBlur={handleInlineSubmit}
                    placeholder={
                      inlineAction.type === 'newFolder' ? 'Folder name...' : 'filename.ext...'
                    }
                    className={`flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-hidden font-mono ${
                      isDark
                        ? 'bg-slate-900 border border-cyan-500 text-white'
                        : 'bg-white border border-cyan-500 text-slate-900'
                    }`}
                  />
                </div>
              )}

              {node.children.map((child) => renderTreeNode(child, depth + (node.path ? 1 : 0)))}
            </div>
          )}
        </div>
      );
    }

    // Render File Node
    const file = node.file!;
    const isActive = file.id === activeFileId;
    const isEditingThis = inlineAction?.type === 'rename' && inlineAction.fileId === file.id;

    if (isEditingThis) {
      return (
        <div
          key={file.id}
          className="flex items-center gap-1 px-1.5 py-1 text-xs"
          style={{ paddingLeft: `${depth * 12}px` }}
        >
          {getFileIcon(node.name, file.kind === 'image')}
          <input
            type="text"
            autoFocus
            value={inlineValue}
            onChange={(e) => setInlineValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleInlineSubmit();
              if (e.key === 'Escape') setInlineAction(null);
            }}
            onBlur={handleInlineSubmit}
            className={`flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-hidden font-mono ${
              isDark
                ? 'bg-slate-900 border border-cyan-500 text-white'
                : 'bg-white border border-cyan-500 text-slate-900'
            }`}
          />
        </div>
      );
    }

    return (
      <div
        key={file.id}
        draggable
        onDragStart={(e) => handleDragStart(e, file.id)}
        onClick={() => onSelectFile(file.id)}
        onContextMenu={(e) => handleContextMenu(e, node)}
        onTouchStart={(e) => handleTouchStart(e, node)}
        onTouchEnd={handleTouchEnd}
        style={{ paddingLeft: `${depth * 12}px` }}
        className={`group flex items-center justify-between py-1 px-1.5 rounded-md cursor-pointer transition text-xs ${
          isActive
            ? isDark
              ? 'bg-cyan-500/20 text-cyan-200 border-l-2 border-cyan-400 font-semibold'
              : 'bg-cyan-100 text-cyan-950 border-l-2 border-cyan-500 font-semibold'
            : isDark
            ? 'hover:bg-slate-800/80 text-slate-300 hover:text-white'
            : 'hover:bg-slate-200 text-slate-700 hover:text-black'
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-hidden">
          {getFileIcon(node.name, file.kind === 'image')}
          <span className="font-mono truncate">{node.name}</span>
        </div>

        {/* Hover / context quick trigger */}
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 transition">
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleContextMenu(e, node);
            }}
            className="p-1 hover:bg-slate-700/60 rounded text-slate-400 hover:text-white"
            title="Options"
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
        onClick={onClose}
      />

      <aside
        style={{ width: `${width}px` }}
        className={`fixed md:relative top-0 bottom-0 left-0 z-40 md:z-20 h-full flex flex-col border-r shrink-0 transition-all shadow-xl md:shadow-none ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
        }`}
      >
        {/* Top Tab Bar (Files / Suggestions) */}
        <div className="flex items-center border-b border-slate-800 bg-slate-950/60 shrink-0">
          <button
            onClick={() => setActiveTab('files')}
            className={`flex-1 py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'files'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900/60'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/30'
            }`}
          >
            <Files className="w-3.5 h-3.5" />
            <span>Files</span>
          </button>

          <button
            onClick={() => setActiveTab('suggestions')}
            className={`flex-1 py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition ${
              activeTab === 'suggestions'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900/60'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/30'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Suggestions</span>
            {suggestions.length > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            )}
          </button>

          {/* Close button on mobile */}
          <button
            onClick={onClose}
            className="md:hidden p-2 text-slate-400 hover:text-white"
            title="Close Sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab 1: Files Explorer */}
        {activeTab === 'files' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Project Switcher Bar */}
            <div className="relative p-2 border-b border-slate-800/80 bg-slate-950/40">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsProjectDropdownOpen(!isProjectDropdownOpen);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition ${
                  isDark
                    ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                    : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800 shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                  <span className="text-xs font-bold truncate">{activeProject.name}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Project Dropdown */}
              {isProjectDropdownOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-2 right-2 top-11 z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100"
                >
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Switch Project
                  </div>

                  <div className="max-h-44 overflow-y-auto space-y-0.5">
                    {projects.map((proj) => (
                      <div
                        key={proj.id}
                        onClick={() => {
                          onSelectProject(proj.id);
                          setIsProjectDropdownOpen(false);
                        }}
                        className={`group flex items-center justify-between px-2 py-1.5 rounded-md text-xs cursor-pointer ${
                          proj.id === activeProject.id
                            ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                            : 'hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <span className="truncate">{proj.name}</span>
                        {proj.id === activeProject.id && (
                          <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-slate-800 pt-1 space-y-0.5">
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        setProjectActionModal({ type: 'create' });
                        setModalInputValue('');
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-cyan-300 hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Project</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        setProjectActionModal({
                          type: 'rename',
                          projectId: activeProject.id,
                          initialValue: activeProject.name,
                        });
                        setModalInputValue(activeProject.name);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-slate-300 hover:bg-slate-800"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Rename Project</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        onDuplicateProject(activeProject.id);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-slate-300 hover:bg-slate-800"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate Project</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        onExportProjectZip();
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-slate-300 hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Project (ZIP)</span>
                    </button>
                    {projects.length > 1 && (
                      <button
                        onClick={() => {
                          setIsProjectDropdownOpen(false);
                          setProjectActionModal({
                            type: 'delete',
                            projectId: activeProject.id,
                          });
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-red-400 hover:bg-red-500/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Project</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Explorer Actions Toolbar */}
            <div className="h-9 px-2 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/40 text-xs shrink-0">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Explorer
              </span>

              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => startCreateFile()}
                  className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white transition"
                  title="New File"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => startCreateFolder()}
                  className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white transition"
                  title="New Folder"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    targetUploadFolderRef.current = '';
                    fileInputRef.current?.click();
                  }}
                  className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white transition"
                  title="Upload Files or Images"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={collapseAllFolders}
                  className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white transition"
                  title="Collapse All Folders"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Tree Container */}
            <div
              className="flex-1 overflow-y-auto p-1.5 space-y-0.5"
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverFolder('');
              }}
              onDrop={(e) => handleDropOnFolder(e, '')}
            >
              {/* Root inline creation */}
              {inlineAction && inlineAction.parentFolder === '' && (
                <div className="flex items-center gap-1 px-1.5 py-1 text-xs">
                  {inlineAction.type === 'newFolder' ? (
                    <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <FileCode className="w-4 h-4 text-cyan-400 shrink-0" />
                  )}
                  <input
                    type="text"
                    autoFocus
                    value={inlineValue}
                    onChange={(e) => setInlineValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleInlineSubmit();
                      if (e.key === 'Escape') setInlineAction(null);
                    }}
                    onBlur={handleInlineSubmit}
                    placeholder={
                      inlineAction.type === 'newFolder' ? 'Folder name...' : 'filename.ext...'
                    }
                    className={`flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-hidden font-mono ${
                      isDark
                        ? 'bg-slate-900 border border-cyan-500 text-white'
                        : 'bg-white border border-cyan-500 text-slate-900'
                    }`}
                  />
                </div>
              )}

              {fileTree.children.map((child) => renderTreeNode(child, 0))}

              {files.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">
                  <p>No files in project</p>
                  <button
                    onClick={() => startCreateFile()}
                    className="mt-2 px-2.5 py-1 bg-cyan-600/30 text-cyan-300 rounded hover:bg-cyan-600/50"
                  >
                    Create index.html
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Suggestions */}
        {activeTab === 'suggestions' && (
          <div className="flex-1 overflow-hidden flex flex-col">
            <LeftSuggestionsPanel
              suggestions={suggestions}
              onSelectSuggestion={onSelectSuggestion}
              language={activeLanguage}
              onClose={() => setActiveTab('files')}
              isDark={isDark}
            />
          </div>
        )}

        {/* Desktop Resize Drag Handle */}
        <div
          onMouseDown={handleResizeStart}
          onTouchStart={handleResizeStart}
          className="hidden md:block absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-cyan-500/50 active:bg-cyan-500 transition-colors z-30"
          title="Drag to resize explorer"
        />
      </aside>

      {/* Hidden File Input for Image & Code Uploads */}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files, targetUploadFolderRef.current);
            e.target.value = '';
          }
        }}
      />

      {/* Right-Click / Touch Context Menu */}
      {contextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1 text-xs w-44 animate-in fade-in zoom-in-95 duration-100"
        >
          {contextMenu.node.isFolder ? (
            <>
              <button
                onClick={() => {
                  startCreateFile(contextMenu.node.path);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
              >
                <FilePlus className="w-3.5 h-3.5 text-cyan-400" />
                <span>New File Here</span>
              </button>
              <button
                onClick={() => {
                  startCreateFolder(contextMenu.node.path);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                <span>New Subfolder</span>
              </button>
              <button
                onClick={() => {
                  targetUploadFolderRef.current = contextMenu.node.path;
                  fileInputRef.current?.click();
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>Upload to Folder</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  startRename(contextMenu.node);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
              >
                <Edit2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Rename</span>
              </button>
              <button
                onClick={() => {
                  if (contextMenu.node.file) onDuplicateFile(contextMenu.node.file.id);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-400" />
                <span>Duplicate</span>
              </button>
              <button
                onClick={() => {
                  if (contextMenu.node.file) {
                    handleDeleteWithConfirm(contextMenu.node.file);
                  }
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-red-400 hover:bg-red-500/20 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal with Reference Warning */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>Delete File</span>
              </div>
              <button
                onClick={() => setDeleteConfirm(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-sm text-slate-200">
                Are you sure you want to delete{' '}
                <strong className="text-white">{deleteConfirm.file.path || deleteConfirm.file.name}</strong>?
              </p>

              {deleteConfirm.references.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-600/40 rounded-lg p-3 text-xs text-amber-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-medium text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>This file is referenced in {deleteConfirm.references.length} file(s):</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 pl-1 text-amber-300/90 font-mono text-[11px] max-h-32 overflow-y-auto">
                    {deleteConfirm.references.map((refPath, idx) => (
                      <li key={idx}>
                        <span className="font-semibold text-white">{refPath}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-amber-400/80">
                    Deleting it will break these links in your project!
                  </p>
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onDeleteFile(deleteConfirm.file.id);
                  setDeleteConfirm(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white shadow transition"
              >
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Project Action Modal (Create, Rename, Delete) */}
      {projectActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-100">
                {projectActionModal.type === 'create'
                  ? 'New Project'
                  : projectActionModal.type === 'rename'
                  ? 'Rename Project'
                  : 'Delete Project'}
              </h3>
              <button
                onClick={() => setProjectActionModal(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4">
              {projectActionModal.type === 'delete' ? (
                <p className="text-xs text-slate-300">
                  Are you sure you want to delete this project and all its files? This action cannot be undone.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Project Name
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={modalInputValue}
                    onChange={(e) => setModalInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (projectActionModal.type === 'create') {
                          onCreateProject(modalInputValue);
                        } else if (projectActionModal.type === 'rename' && projectActionModal.projectId) {
                          onRenameProject(projectActionModal.projectId, modalInputValue);
                        }
                        setProjectActionModal(null);
                      }
                    }}
                    placeholder="e.g. My Portfolio"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white outline-hidden focus:border-cyan-400"
                  />
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                onClick={() => setProjectActionModal(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (projectActionModal.type === 'create') {
                    onCreateProject(modalInputValue);
                  } else if (projectActionModal.type === 'rename' && projectActionModal.projectId) {
                    onRenameProject(projectActionModal.projectId, modalInputValue);
                  } else if (projectActionModal.type === 'delete' && projectActionModal.projectId) {
                    onDeleteProject(projectActionModal.projectId);
                  }
                  setProjectActionModal(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow transition ${
                  projectActionModal.type === 'delete'
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold'
                }`}
              >
                {projectActionModal.type === 'delete' ? 'Delete' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
