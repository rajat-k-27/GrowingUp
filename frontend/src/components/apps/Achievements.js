import Window from "../Window";
import { Trophy, Check, Plus, Trash2, Pencil } from "lucide-react";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useSocket } from "../SocketProvider";
import toast from "react-hot-toast";
import ConfirmModal from "../ConfirmModal";

export default function Achievements({ onClose, identity, roomCode }) {
  const { socket } = useSocket();

  const [achievements, setAchievements] = useState([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [editingItem, setEditingItem] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  useEffect(() => {
    if (!socket) return;
    
    const handleNewAchievement = (data) => {
      setAchievements(prev => {
        return prev.map(ach => 
          ach.id === data.id ? { ...ach, unlocked: data.unlocked, unlockedBy: data.unlockedBy } : ach
        );
      });
    };

    const handleNewAchievementCreated = (data) => {
      setAchievements(prev => {
        if (prev.find(a => a.id === data.id)) return prev;
        return [...prev, data];
      });
    };

    const handleAchievementUpdated = (updated) => {
      setAchievements(prev =>
        prev.map(a => (a.id === updated.id ? { ...a, ...updated } : a))
      );
    };

    const handleAchievementsList = (dbList) => {
      setAchievements(prev => {
        let merged = [...prev];
        dbList.forEach(dbAch => {
          const idx = merged.findIndex(a => a.id === dbAch.id);
          if (idx !== -1) {
            merged[idx] = { ...merged[idx], ...dbAch };
          } else {
            merged.push(dbAch);
          }
        });
        // Filter out any duplicates entirely to guarantee React keys are unique
        return merged.filter((a, i, self) => self.findIndex(t => t.id === a.id) === i);
      });
    };

    const handleAchievementDeleted = (id) => {
      setAchievements(prev => prev.filter(a => a.id !== id));
    };

    const fetchAchievements = () => {
      socket.emit("getAchievements", roomCode);
    };

    socket.on("newAchievement", handleNewAchievement);
    socket.on("newAchievementCreated", handleNewAchievementCreated);
    socket.on("achievementUpdated", handleAchievementUpdated);
    socket.on("achievementsList", handleAchievementsList);
    socket.on("achievementDeleted", handleAchievementDeleted);
    socket.on("connect", fetchAchievements);
    
    fetchAchievements();

    return () => {
      socket.off("newAchievement", handleNewAchievement);
      socket.off("newAchievementCreated", handleNewAchievementCreated);
      socket.off("achievementUpdated", handleAchievementUpdated);
      socket.off("achievementsList", handleAchievementsList);
      socket.off("achievementDeleted", handleAchievementDeleted);
      socket.off("connect", fetchAchievements);
    };
  }, [socket, roomCode]);

  const handleUnlock = (id) => {
    if (!socket) return;
    const ach = achievements.find(a => a.id === id);
    if (ach) {
      let currentUnlockedBy = ach.unlockedBy ? ach.unlockedBy.split(" & ") : [];
      
      // If we are already in the list, remove us
      if (currentUnlockedBy.includes(identity)) {
        currentUnlockedBy = currentUnlockedBy.filter(u => u !== identity);
      } else {
        // Add us to the list
        if (currentUnlockedBy.includes("SYSTEM")) currentUnlockedBy = []; // Override SYSTEM
        currentUnlockedBy.push(identity);
      }

      const newUnlockedState = currentUnlockedBy.length > 0;
      const newUnlockedBy = newUnlockedState ? currentUnlockedBy.join(" & ") : null;
      
      setAchievements(prev => prev.map(a => 
        a.id === id ? { ...a, unlocked: newUnlockedState, unlockedBy: newUnlockedBy } : a
      ));
      socket.emit("unlockAchievement", { id, unlocked: newUnlockedState, unlockedBy: newUnlockedBy, roomCode });
    }
  };

  const handleCreate = (e) => {
    e.preventDefault();
    if (!socket) return;

    if (!newTitle.trim() || !newDesc.trim()) {
      toast.error("TITLE AND DESCRIPTION ARE REQUIRED");
      return;
    }
    
    const newAch = {
      id: "CUSTOM_" + Date.now(),
      title: newTitle.trim().toUpperCase(),
      desc: newDesc.trim(),
      unlocked: false,
      unlockedBy: null,
      roomCode
    };

    socket.emit("createAchievement", newAch);
    setAchievements(prev => [...prev, newAch]);
    
    setNewTitle("");
    setNewDesc("");
    setIsCreating(false);
    toast.success("ACHIEVEMENT CREATED");
  };

  const handleStartEdit = (e, ach) => {
    e.stopPropagation();
    setEditingItem(ach);
    setEditTitle(ach.title || "");
    setEditDesc(ach.desc || ach.description || "");
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!socket || !editingItem) return;

    if (!editTitle.trim() || !editDesc.trim()) {
      toast.error("TITLE AND DESCRIPTION CANNOT BE EMPTY");
      return;
    }

    const updatedData = {
      id: editingItem.id,
      title: editTitle.trim().toUpperCase(),
      desc: editDesc.trim(),
      description: editDesc.trim(),
      roomCode,
    };

    socket.emit("updateAchievement", updatedData);
    setAchievements((prev) =>
      prev.map((a) => (a.id === editingItem.id ? { ...a, ...updatedData } : a))
    );

    setEditingItem(null);
    toast.success("ACHIEVEMENT UPDATED");
  };

  const handleDelete = (e, id) => {
    e.stopPropagation();
    setDeleteConfirmId(id);
  };

  const unlockedCount = achievements.filter(a => a.unlocked).length;

  return (
    <Window title="ACHIEVEMENTS" onClose={onClose} icon={Trophy}>
      <div className="flex flex-col h-full font-mono">
        <div className="flex justify-between items-end border-b border-yellow-900/50 pb-2 mb-2">
          <h2 className="text-yellow-500 font-bold tracking-widest text-lg">TROPHY ROOM</h2>
          <span className="text-yellow-600 text-xs">UNLOCKED: {unlockedCount}/{achievements.length}</span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-2 mb-4">
          {achievements.length === 0 && (
            <div className="flex flex-col items-center justify-center p-8 text-center text-gray-500 border border-dashed border-gray-800 rounded-lg my-4">
              <Trophy size={32} className="text-yellow-600/40 mb-2" />
              <span className="text-xs font-mono font-bold text-gray-400">NO TROPHIES REGISTERED</span>
              <span className="text-[10px] text-gray-600 mt-1">Add custom achievements below to unlock milestones together.</span>
            </div>
          )}

          {achievements.map((ach, i) => {
            const isEditing = editingItem && editingItem.id === ach.id;

            if (isEditing) {
              return (
                <form
                  key={ach.id}
                  onSubmit={handleSaveEdit}
                  className="bg-yellow-950/30 border border-yellow-700/60 p-3 space-y-2 rounded"
                >
                  <div className="flex justify-between items-center text-xs text-yellow-500 font-bold">
                    <span>EDIT ACHIEVEMENT</span>
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="text-gray-400 hover:text-white"
                    >
                      CANCEL
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="ACHIEVEMENT TITLE"
                    className="w-full bg-black border border-gray-700 p-2 text-xs text-white focus:border-yellow-500 outline-none"
                  />
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Description"
                    className="w-full bg-black border border-gray-700 p-2 text-xs text-white focus:border-yellow-500 outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="flex-1 bg-black border border-gray-700 text-gray-400 p-1.5 text-xs"
                    >
                      CANCEL
                    </button>
                    <button
                      type="submit"
                      className="flex-1 bg-yellow-900 border border-yellow-700 text-yellow-300 p-1.5 text-xs hover:bg-yellow-800 transition-colors"
                    >
                      SAVE CHANGES
                    </button>
                  </div>
                </form>
              );
            }

            return (
              <motion.div 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                key={ach.id} 
                onClick={() => handleUnlock(ach.id)}
                className={`relative p-3 border flex items-start gap-4 transition-colors ${
                  ach.unlocked ? 'border-yellow-500/50 bg-yellow-950/20' : 'border-gray-800 bg-black/40 opacity-50 cursor-pointer hover:border-gray-500 hover:opacity-100'
                }`}
              >
                <div className="mt-1">
                  {ach.unlocked ? <Trophy className="text-yellow-500" size={20} /> : <Trophy className="text-gray-600" size={20} />}
                </div>
                <div className="flex-1 pr-14">
                  <div className={`font-bold text-sm ${ach.unlocked ? 'text-yellow-400' : 'text-gray-500'}`}>{ach.title}</div>
                  <div className="text-xs text-gray-400 mt-1">{ach.desc || ach.description}</div>
                  {ach.unlocked && <div className="text-[10px] text-yellow-600 mt-2 flex items-center gap-1"><Check size={12}/> Unlocked by: {ach.unlockedBy}</div>}
                </div>
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button 
                    onClick={(e) => handleStartEdit(e, ach)}
                    className="text-gray-500 hover:text-yellow-400 transition-colors p-1 cursor-pointer"
                    title="Edit achievement"
                  >
                    <Pencil size={13} />
                  </button>
                  <button 
                    onClick={(e) => handleDelete(e, ach.id)}
                    className="text-gray-500 hover:text-red-500 transition-colors p-1 cursor-pointer"
                    title="Delete achievement"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>

        {isCreating ? (
          <form onSubmit={handleCreate} className="bg-gray-900 border border-gray-800 p-4 space-y-3">
            <h3 className="text-yellow-500 text-xs tracking-widest">CREATE CUSTOM ACHIEVEMENT</h3>
            <input 
              type="text" 
              placeholder="ACHIEVEMENT TITLE" 
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              className="w-full bg-black border border-gray-700 p-2 text-xs text-white focus:border-yellow-500 outline-none"
            />
            <input 
              type="text" 
              placeholder="Description (How to unlock)" 
              value={newDesc}
              onChange={e => setNewDesc(e.target.value)}
              className="w-full bg-black border border-gray-700 p-2 text-xs text-white focus:border-yellow-500 outline-none"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setIsCreating(false)} className="flex-1 bg-black border border-gray-700 text-gray-400 p-2 text-xs">CANCEL</button>
              <button type="submit" className="flex-1 bg-yellow-950 border border-yellow-900 text-yellow-500 p-2 text-xs hover:bg-yellow-900 transition-colors">CREATE</button>
            </div>
          </form>
        ) : (
          <button 
            onClick={() => setIsCreating(true)}
            className="w-full bg-black border border-dashed border-gray-700 text-gray-500 hover:border-yellow-500 hover:text-yellow-500 transition-colors p-3 text-xs flex justify-center items-center gap-2"
          >
            <Plus size={14} /> ADD CUSTOM ACHIEVEMENT
          </button>
        )}
      </div>

      <ConfirmModal 
        isOpen={!!deleteConfirmId}
        onClose={() => setDeleteConfirmId(null)}
        onConfirm={() => {
          if (socket && deleteConfirmId) {
            socket.emit("deleteAchievement", { id: deleteConfirmId, roomCode });
            setAchievements(prev => prev.filter(a => a.id !== deleteConfirmId));
          }
        }}
        title="DELETE ACHIEVEMENT"
        message="Are you sure you want to delete this custom achievement? It will be removed for everyone."
      />

    </Window>
  );
}
