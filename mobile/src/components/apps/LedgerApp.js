import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../theme/colors';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';

export const LedgerApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket, roomUsers: contextRoomUsers, roomMembers: contextRoomMembers } = useSocket();
  const { user, activeRoomCode } = useAuth();
  const identity = user?.username || 'You';

  const modalTopPadding = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 6
    : Math.max(insets.top, 16) + 4;

  const [expenses, setExpenses] = useState([]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Edit states
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');

  // Modals
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [deleteExpenseId, setDeleteExpenseId] = useState(null);
  const [ledgerAlert, setLedgerAlert] = useState(null);

  // Users in room
  const [roomUsers, setRoomUsers] = useState([identity]);
  const [roomMembers, setRoomMembers] = useState([]);
  // Empty array means "ALL"
  const [splitWithSelection, setSplitWithSelection] = useState([]);

  useEffect(() => {
    if (!socket || !visible) return;

    const fetchInit = () => {
      socket.emit('getLedgerHistory', activeRoomCode);
      socket.emit('getRoomUsers', activeRoomCode);
      socket.emit('getRoomMembers', activeRoomCode);
    };

    fetchInit();

    const handleLedgerHistory = (data) => {
      setExpenses(Array.isArray(data) ? data : []);
      setIsLoading(false);
    };

    const handleNewExpense = (exp) => {
      setExpenses((prev) => [exp, ...prev]);
    };

    const handleExpenseDeleted = (id) => {
      setExpenses((prev) => prev.filter((e) => e._id !== id));
    };

    const handleExpenseUpdated = (updatedExp) => {
      setExpenses((prev) =>
        prev.map((e) => (e._id === updatedExp._id ? updatedExp : e))
      );
    };

    const handleRoomUsers = (users) => {
      if (Array.isArray(users)) setRoomUsers(users);
    };

    const handleRoomMembers = (members) => {
      if (Array.isArray(members)) setRoomMembers(members);
    };

    socket.on('ledgerHistory', handleLedgerHistory);
    socket.on('newExpense', handleNewExpense);
    socket.on('expenseDeleted', handleExpenseDeleted);
    socket.on('expenseUpdated', handleExpenseUpdated);
    socket.on('roomUsers', handleRoomUsers);
    socket.on('roomMembers', handleRoomMembers);

    return () => {
      socket.off('ledgerHistory', handleLedgerHistory);
      socket.off('newExpense', handleNewExpense);
      socket.off('expenseDeleted', handleExpenseDeleted);
      socket.off('expenseUpdated', handleExpenseUpdated);
      socket.off('roomUsers', handleRoomUsers);
      socket.off('roomMembers', handleRoomMembers);
    };
  }, [socket, visible, activeRoomCode]);

  // Calculations for involved unsettled debts
  const involvedExpenses = expenses.filter((exp) => {
    if (exp.paidBy === identity) return true;
    if (!exp.splitWith || exp.splitWith.length === 0) return true;
    return exp.splitWith.includes(identity);
  });

  const activeExpenses = involvedExpenses.filter((e) => !e.settled);
  const historyExpenses = involvedExpenses.filter((e) => e.settled);
  const totalSpent = activeExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // allKnownUsers includes historical participants, current online participants, and all members
  const allKnownUsers = Array.from(
    new Set([
      ...(roomUsers || []),
      ...(contextRoomUsers || []),
      ...(roomMembers || []),
      ...(contextRoomMembers || []),
      ...expenses.flatMap((e) => e.splitWith || []),
      ...expenses.map((e) => e.paidBy),
      identity,
    ].filter(Boolean))
  );

  // Balances calculation matching web SharedBrain
  const balances = allKnownUsers
    .map((userName) => {
      let balance = 0;
      let paid = 0;

      activeExpenses.forEach((exp) => {
        const splitters =
          exp.splitWith && exp.splitWith.length > 0 ? exp.splitWith : allKnownUsers;
        const share = Number(exp.amount) / (splitters.length || 1);

        if (exp.paidBy === userName) {
          balance += Number(exp.amount);
          paid += Number(exp.amount);

          if (exp.markedPaidBy && exp.markedPaidBy.length > 0) {
            balance -= share * exp.markedPaidBy.length;
          }
        }

        if (splitters.includes(userName)) {
          balance -= share;

          if (exp.markedPaidBy && exp.markedPaidBy.includes(userName)) {
            balance += share;
          }
        }
      });

      return { name: userName, paid, balance };
    })
    .filter((b) => b.paid !== 0 || Math.abs(b.balance) > 0.01)
    .sort((a, b) => b.balance - a.balance);

  const myBalance = balances.find((b) => b.name === identity)?.balance || 0;

  // Pairwise net debts for individual breakdown
  const pairwise = {};
  activeExpenses.forEach((exp) => {
    const splitters =
      exp.splitWith && exp.splitWith.length > 0 ? exp.splitWith : allKnownUsers;
    const share = Number(exp.amount) / (splitters.length || 1);

    splitters.forEach((splitter) => {
      if (splitter === exp.paidBy) return;
      if (exp.markedPaidBy && exp.markedPaidBy.includes(splitter)) return;

      if (!pairwise[splitter]) pairwise[splitter] = {};
      pairwise[splitter][exp.paidBy] =
        (pairwise[splitter][exp.paidBy] || 0) + share;
    });
  });

  const myDebts = [];
  const myCredits = [];

  allKnownUsers.forEach((otherUser) => {
    if (otherUser === identity) return;
    const iOweThem = (pairwise[identity] && pairwise[identity][otherUser]) || 0;
    const theyOweMe = (pairwise[otherUser] && pairwise[otherUser][identity]) || 0;

    const net = theyOweMe - iOweThem;
    if (net > 0.01) myCredits.push({ name: otherUser, amount: net });
    else if (net < -0.01) myDebts.push({ name: otherUser, amount: Math.abs(net) });
  });

  const toggleSplitUser = (u) => {
    try {
      Haptics.selectionAsync();
    } catch { }

    setSplitWithSelection((prev) => {
      if (prev.includes(u)) {
        return prev.filter((name) => name !== u);
      }

      return [...prev, u];
    });
  };

  const handleAddExpense = () => {
    const parsedAmount = parseFloat(amount);
    if (!title.trim() || isNaN(parsedAmount) || parsedAmount <= 0) {
      setLedgerAlert({ title: 'REQUIRED FIELD', message: 'Please enter a valid expense description and amount.' });
      return;
    }

    if (splitWithSelection.length === 0) {
      setLedgerAlert({ title: 'SPLIT SELECTION', message: 'Please select at least one member to split the expense.' });
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch { }

    const expData = {
      title: title.trim(),
      amount: parsedAmount,
      paidBy: identity,
      splitWith: splitWithSelection,
      roomCode: activeRoomCode,
    };

    socket?.emit('createExpense', expData);
    setTitle('');
    setAmount('');
    setSplitWithSelection([]);
  };

  const handleSettle = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch { }
    socket?.emit('settleDebts', { roomCode: activeRoomCode });
    setShowSettleModal(false);
  };

  const startEditing = (exp) => {
    setEditingId(exp._id);
    setEditTitle(exp.title);
    setEditAmount(String(exp.amount));
  };

  const saveEdit = (id) => {
    const parsed = parseFloat(editAmount);
    if (!editTitle.trim() || isNaN(parsed) || parsed <= 0) return;

    socket?.emit('editExpense', {
      id,
      title: editTitle.trim(),
      amount: parsed,
      roomCode: activeRoomCode,
    });
    setEditingId(null);
  };

  const handleDelete = (id) => {
    setDeleteExpenseId(id);
  };

  const handleConfirmDeleteExpense = () => {
    if (deleteExpenseId) {
      socket?.emit('deleteExpense', { id: deleteExpenseId, roomCode: activeRoomCode });
      setDeleteExpenseId(null);
    }
  };

  const handleMarkPaid = (id) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch { }
    socket?.emit('markExpensePaid', { id, roomCode: activeRoomCode });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          {/* Apple Bottom-Sheet / Modal Drag Pill */}
          <View style={[styles.sheetHandleContainer, { paddingTop: modalTopPadding }]}>
            <View style={styles.sheetHandle} />
          </View>

          {/* Apple-grade Frosted Navigation Bar */}
          <View style={styles.appBar}>
            <View style={styles.appBarLeft}>
              <View style={styles.appIconCircle}>
                <Feather name="credit-card" size={17} color={COLORS.green} />
              </View>
              <Text style={styles.appBarTitle}>LEDGER</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(insets.bottom, 24) + 20 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* The DEBT SCALE Card (Apple Glassmorphic Card) */}
            <View style={styles.debtScaleCard}>

              <View style={styles.debtScaleHeader}>
                <View style={styles.headerLine} />
                <Text style={styles.debtScaleTitle}>THE DEBT SCALE</Text>
                <View style={styles.headerLine} />
              </View>

              <View style={styles.barsContainer}>
                {balances.length === 0 ? (
                  <Text style={styles.emptyBalancesText}>NO ACTIVE BALANCES</Text>
                ) : (
                  balances.map((b, i) => {
                    const widthPercent = Math.min(
                      100,
                      Math.max(4, (b.paid / (totalSpent || 1)) * 100)
                    );
                    const isMe = b.name === identity;
                    const isOwed = b.balance > 0.01;
                    const isOwes = b.balance < -0.01;

                    return (
                      <View key={i} style={styles.balanceItem}>
                        <View style={styles.balanceRowLabels}>
                          <Text
                            style={[
                              styles.balanceUserName,
                              isMe && styles.balanceUserNameHighlight,
                            ]}
                          >
                            {b.name} {isMe ? '(YOU)' : ''}
                          </Text>
                          <Text
                            style={[
                              styles.balanceStatusBadge,
                              isOwed
                                ? styles.statusOwed
                                : isOwes
                                  ? styles.statusOwes
                                  : styles.statusSettled,
                            ]}
                          >
                            {isOwed
                              ? `OWED ₹${b.balance.toFixed(0)}`
                              : isOwes
                                ? `OWES ₹${Math.abs(b.balance).toFixed(0)}`
                                : 'SETTLED'}
                          </Text>
                        </View>
                        {/* Progress Bar Track */}
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              { width: `${widthPercent}%` },
                              isMe ? styles.progressFillOrange : styles.progressFillWhite,
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              {/* Total Active & Your Status Bottom Bar */}
              <View style={styles.scaleFooter}>
                <View>
                  <Text style={styles.footerLabel}>TOTAL ACTIVE</Text>
                  <Text style={styles.footerValueLarge}>₹{totalSpent.toFixed(0)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.footerLabel}>YOUR STATUS</Text>
                  <Text
                    style={[
                      styles.footerValueLarge,
                      myBalance > 0.01
                        ? styles.statusOwed
                        : myBalance < -0.01
                          ? styles.statusOwes
                          : styles.statusSettled,
                    ]}
                  >
                    {myBalance > 0.01
                      ? `+ ₹${myBalance.toFixed(0)}`
                      : myBalance < -0.01
                        ? `- ₹${Math.abs(myBalance).toFixed(0)}`
                        : 'EQUAL'}
                  </Text>
                </View>
              </View>

              {/* Individual Pairwise Breakdown (You Owe / Owes You) */}
              {(myDebts.length > 0 || myCredits.length > 0) && (
                <View style={styles.breakdownSection}>
                  <Text style={styles.breakdownTitle}>INDIVIDUAL BREAKDOWN</Text>
                  {myDebts.map((d, i) => (
                    <View key={`debt-${i}`} style={styles.debtItemRow}>
                      <Text style={styles.debtItemText}>
                        YOU OWE <Text style={styles.debtUserHighlight}>{d.name}</Text>
                      </Text>
                      <Text style={styles.debtAmountRed}>₹{d.amount.toFixed(0)}</Text>
                    </View>
                  ))}
                  {myCredits.map((c, i) => (
                    <View key={`credit-${i}`} style={styles.creditItemRow}>
                      <Text style={styles.creditItemText}>
                        <Text style={styles.creditUserHighlight}>{c.name}</Text> OWES YOU
                      </Text>
                      <Text style={styles.creditAmountGreen}>₹{c.amount.toFixed(0)}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Settle My Debts Button */}
              {activeExpenses.some((e) => e.paidBy === identity) && (
                <TouchableOpacity
                  style={styles.settleMyDebtsBtn}
                  onPress={() => setShowSettleModal(true)}
                  activeOpacity={0.8}
                >
                  <Feather name="shield" size={14} color={COLORS.green} />
                  <Text style={styles.settleMyDebtsText}>SETTLE MY DEBTS</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Quick Add Expense Form */}
            <View style={styles.addExpenseCard}>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.titleInput}
                  placeholder="What did we buy?"
                  placeholderTextColor={COLORS.textMuted}
                  value={title}
                  onChangeText={setTitle}
                />
                <View style={styles.amountInputWrapper}>
                  <Text style={styles.currencySymbol}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0"
                    placeholderTextColor={COLORS.textMuted}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.addBottomRow}>
                <TouchableOpacity
                  style={styles.splitGroupBtn}
                  onPress={() => setShowSplitModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.splitPrefix}>SPLIT:</Text>
                  <Text style={styles.splitTargetText} numberOfLines={1}>
                    {splitWithSelection.length === 0
                      ? 'SELECT MEMBERS'
                      : splitWithSelection.length === allKnownUsers.length
                        ? 'ALL MEMBERS'
                        : splitWithSelection.length === 1
                          ? splitWithSelection[0]
                          : `${splitWithSelection.length} MEMBERS`}
                  </Text>
                  <Feather name="chevron-down" size={14} color={COLORS.green} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.submitAddBtn,
                    (!title.trim() || !amount) && styles.submitAddBtnDisabled,
                  ]}
                  onPress={handleAddExpense}
                  disabled={!title.trim() || !amount}
                  activeOpacity={0.8}
                >
                  <Feather name="plus" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Active Debts List */}
            <View style={styles.activeDebtsHeader}>
              <Text style={styles.sectionHeaderTitle}>ACTIVE DEBTS</Text>
              <Text style={styles.sectionCounter}>{activeExpenses.length}</Text>
            </View>

            {activeExpenses.length === 0 && !isLoading ? (
              <View style={styles.emptyDebtsBox}>
                <Feather name="check-circle" size={26} color={COLORS.textMuted} />
                <Text style={styles.emptyDebtsText}>NO ACTIVE DEBTS</Text>
              </View>
            ) : (
              activeExpenses.map((exp) => (
                <View key={exp._id} style={styles.expenseItemCard}>
                  {editingId === exp._id ? (
                    <View style={styles.editRow}>
                      <TextInput
                        style={styles.inlineEditTitle}
                        value={editTitle}
                        onChangeText={setEditTitle}
                        placeholder="Title"
                        placeholderTextColor={COLORS.textMuted}
                      />
                      <TextInput
                        style={styles.inlineEditAmount}
                        value={editAmount}
                        onChangeText={setEditAmount}
                        keyboardType="numeric"
                        placeholder="Amount"
                        placeholderTextColor={COLORS.textMuted}
                      />
                      <TouchableOpacity
                        style={styles.saveEditBtn}
                        onPress={() => saveEdit(exp._id)}
                      >
                        <Feather name="check" size={16} color={COLORS.green} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.cancelEditBtn}
                        onPress={() => setEditingId(null)}
                      >
                        <Feather name="x" size={16} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.expenseMainRow}>
                      <View style={styles.expenseDetails}>
                        <Text style={styles.expenseItemTitle} numberOfLines={1}>
                          {exp.title}
                        </Text>
                        <Text style={styles.expenseSubDetails} numberOfLines={1}>
                          Paid by{' '}
                          <Text
                            style={[
                              styles.boldPaidBy,
                              exp.paidBy === identity && styles.orangePaidBy,
                            ]}
                          >
                            {exp.paidBy}
                          </Text>
                          {'  '}•{'  '}Split:{' '}
                          <Text style={styles.splitHighlight}>
                            {exp.splitWith && exp.splitWith.length > 0
                              ? exp.splitWith.join(', ')
                              : 'ALL'}
                          </Text>
                        </Text>
                        {exp.markedPaidBy && exp.markedPaidBy.length > 0 && (
                          <Text style={styles.markedPaidText}>
                            Paid by: {exp.markedPaidBy.join(', ')}
                          </Text>
                        )}
                      </View>

                      <View style={styles.expenseActionRight}>
                        <Text style={styles.expenseAmountText}>₹{exp.amount}</Text>

                        {/* If created by current user: Edit and Delete buttons */}
                        {exp.paidBy === identity ? (
                          <View style={styles.creatorActions}>
                            <TouchableOpacity
                              onPress={() => startEditing(exp)}
                              style={styles.iconActionBtn}
                            >
                              <Feather name="edit-2" size={13} color={COLORS.textSecondary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleDelete(exp._id)}
                              style={styles.iconActionBtn}
                            >
                              <Feather name="trash-2" size={13} color={COLORS.red} />
                            </TouchableOpacity>
                          </View>
                        ) : (
                          /* If someone else paid: I PAID toggle */
                          <View style={{ marginLeft: 6 }}>
                            {exp.markedPaidBy && exp.markedPaidBy.includes(identity) ? (
                              <View style={styles.paidBadge}>
                                <Feather name="check" size={12} color={COLORS.green} />
                                <Text style={styles.paidBadgeText}>PAID</Text>
                              </View>
                            ) : (
                              <TouchableOpacity
                                style={styles.iPaidBtn}
                                onPress={() => handleMarkPaid(exp._id)}
                                activeOpacity={0.8}
                              >
                                <Text style={styles.iPaidBtnText}>I PAID</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>
                    </View>
                  )}
                </View>
              ))
            )}

            {/* Settled Archive Collapsible */}
            {historyExpenses.length > 0 && (
              <View style={styles.archiveSection}>
                <TouchableOpacity
                  style={styles.archiveToggleBtn}
                  onPress={() => setShowArchive(!showArchive)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.archiveToggleText}>
                    SETTLED ARCHIVE ({historyExpenses.length})
                  </Text>
                  <Text style={styles.archiveShowHideText}>
                    {showArchive ? 'HIDE' : 'SHOW'}
                  </Text>
                </TouchableOpacity>

                {showArchive &&
                  historyExpenses.map((exp) => (
                    <View key={exp._id} style={styles.archiveItem}>
                      <View>
                        <Text style={styles.archiveTitle} numberOfLines={1}>
                          {exp.title}
                        </Text>
                        <Text style={styles.archiveSub}>Paid by {exp.paidBy}</Text>
                      </View>
                      <Text style={styles.archiveAmount}>₹{exp.amount}</Text>
                    </View>
                  ))}
              </View>
            )}
          </ScrollView>

          {/* Settle Debts Confirmation Modal */}
          {showSettleModal && (
            <Modal transparent animationType="fade" visible={showSettleModal}>
              <View style={styles.modalBackdrop}>
                <View style={styles.settleModalCard}>
                  <View style={styles.shieldIconRing}>
                    <Feather name="alert-triangle" size={32} color={COLORS.red} />
                  </View>
                  <Text style={styles.settleModalTitle}>SETTLE MY DEBTS?</Text>
                  <Text style={styles.settleModalBody}>
                    This will mark all active debts created by YOU as SETTLED and archive
                    them. Ensure real-world transactions are complete.
                  </Text>
                  <View style={styles.modalBtnRow}>
                    <TouchableOpacity
                      style={styles.modalCancelBtn}
                      onPress={() => setShowSettleModal(false)}
                    >
                      <Text style={styles.modalCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.modalConfirmBtn}
                      onPress={handleSettle}
                    >
                      <Text style={styles.modalConfirmText}>Confirm</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* Split Member Selection Modal */}
          {showSplitModal && (
            <Modal transparent animationType="fade" visible={showSplitModal}>
              <View style={styles.modalBackdrop}>
                <View style={styles.splitModalCard}>
                  <View style={styles.splitModalHeader}>
                    <View style={styles.splitHeaderLeft}>
                      <Feather name="users" size={18} color={COLORS.green} />
                      <Text style={styles.splitModalTitle}>SELECT MEMBERS</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setShowSplitModal(false)}
                      style={styles.modalCloseCircle}
                    >
                      <Ionicons name="close" size={18} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.splitSubHeader}>
                    <Text style={styles.splitSubLabel}>SPLIT GROUP</Text>
                    <TouchableOpacity
                      onPress={() => {
                        const allSelected =
                          allKnownUsers.length > 0 &&
                          allKnownUsers.every((u) => splitWithSelection.includes(u));

                        setSplitWithSelection(allSelected ? [] : [...allKnownUsers]);
                      }}
                      style={styles.selectAllBtn}
                    >
                      <Text style={styles.selectAllText}>
                        {allKnownUsers.length > 0 &&
                          allKnownUsers.every((u) => splitWithSelection.includes(u))
                          ? 'UNSELECT ALL'
                          : 'SELECT ALL'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 280 }}>
                    {allKnownUsers.map((userName) => {
                      const isSelected = splitWithSelection.includes(userName); const isOnline = roomUsers.includes(userName);
                      const isMe = userName === identity;

                      return (
                        <TouchableOpacity
                          key={userName}
                          style={[
                            styles.memberRow,
                            isSelected && styles.memberRowSelected,
                          ]}
                          onPress={() => toggleSplitUser(userName)}
                          activeOpacity={0.7}
                        >
                          <View style={styles.memberLeft}>
                            <View
                              style={[
                                styles.onlineDot,
                                isOnline ? styles.dotGreen : styles.dotGray,
                              ]}
                            />
                            <Text
                              style={[
                                styles.memberNameText,
                                isSelected && styles.memberNameTextSelected,
                              ]}
                            >
                              {userName}
                            </Text>
                          </View>

                          <View style={styles.memberRight}>
                            {isMe && <Text style={styles.youBadge}>YOU</Text>}
                            {!isOnline && (
                              <Text style={styles.offlineBadge}>INACTIVE</Text>
                            )}
                            <View
                              style={[
                                styles.checkbox,
                                isSelected && styles.checkboxActive,
                              ]}
                            >
                              {isSelected && (
                                <Feather name="check" size={13} color="#FFFFFF" />
                              )}
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <TouchableOpacity
                    style={styles.doneSplitBtn}
                    onPress={() => setShowSplitModal(false)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.doneSplitText}>Done</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )}

          {/* Delete Expense Confirm Modal */}
          <ConfirmModal
            visible={!!deleteExpenseId}
            onClose={() => setDeleteExpenseId(null)}
            onConfirm={handleConfirmDeleteExpense}
            title="DELETE TRANSACTION"
            message="Are you sure you want to delete this expense record from the ledger?"
            confirmText="DELETE"
            cancelText="CANCEL"
            confirmVariant="red"
            icon="trash-2"
          />

          {/* Validation Alert Modal */}
          <ConfirmModal
            visible={!!ledgerAlert}
            onClose={() => setLedgerAlert(null)}
            onConfirm={() => setLedgerAlert(null)}
            title={ledgerAlert?.title || 'NOTICE'}
            message={ledgerAlert?.message || ''}
            confirmText="OK"
            cancelText=""
            confirmVariant="blue"
            icon="alert-circle"
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDark,
  },
  sheetHandleContainer: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
    backgroundColor: 'rgba(28, 30, 38, 0.90)',
  },
  sheetHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(28, 30, 38, 0.90)',
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  appIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(48, 209, 88, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  appBarSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '400',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },

  // Debt Scale Card (Apple Vision / Liquid Glass)
  debtScaleCard: {
    backgroundColor: 'rgba(28, 30, 38, 0.75)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 20,
    marginBottom: 16,
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.appleCard,
  },
  cardSpecular: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  debtScaleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    gap: 10,
  },
  headerLine: {
    width: 30,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  debtScaleTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 2,
  },
  barsContainer: {
    gap: 14,
  },
  emptyBalancesText: {
    textAlign: 'center',
    fontSize: 11,
    color: COLORS.textMuted,
    letterSpacing: 1.5,
    paddingVertical: 10,
  },
  balanceItem: {},
  balanceRowLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  balanceUserName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.cream,
  },
  balanceUserNameHighlight: {
    color: COLORS.green,
    fontWeight: '700',
  },
  balanceStatusBadge: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statusOwed: {
    color: COLORS.green,
  },
  statusOwes: {
    color: COLORS.red,
  },
  statusSettled: {
    color: COLORS.textMuted,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressFillOrange: {
    backgroundColor: COLORS.green,
  },
  progressFillWhite: {
    backgroundColor: '#FFFFFF',
  },
  scaleFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  footerLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
    marginBottom: 4,
  },
  footerValueLarge: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },

  // Pairwise Breakdown
  breakdownSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 8,
  },
  breakdownTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 4,
  },
  debtItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 69, 58, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.25)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  debtItemText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  debtUserHighlight: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  debtAmountRed: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.red,
  },
  creditItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(48, 209, 88, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.25)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  creditItemText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  creditUserHighlight: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  creditAmountGreen: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.green,
  },
  settleMyDebtsBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    paddingVertical: 12,
    borderRadius: 16,
  },
  settleMyDebtsText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.green,
    letterSpacing: 1.2,
  },

  // Add Expense Card
  addExpenseCard: {
    backgroundColor: 'rgba(28, 30, 38, 0.75)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    padding: 16,
    marginBottom: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  titleInput: {
    flex: 1,
    height: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  amountInputWrapper: {
    width: 100,
    height: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  currencySymbol: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.green,
    marginRight: 4,
  },
  amountInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  addBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.32)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    gap: 6,
    maxWidth: '75%',
  },
  splitPrefix: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  splitTargetText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.blue,
    letterSpacing: 0.5,
  },
  submitAddBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.appleButton,
  },
  submitAddBtnDisabled: {
    opacity: 0.35,
  },

  // Active Debts List
  activeDebtsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  sectionHeaderTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1.5,
  },
  sectionCounter: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.green,
  },
  emptyDebtsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    gap: 8,
  },
  emptyDebtsText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
  },
  expenseItemCard: {
    backgroundColor: 'rgba(28, 30, 38, 0.70)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    marginBottom: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  expenseMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  expenseDetails: {
    flex: 1,
  },
  expenseItemTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: -0.2,
    marginBottom: 4,
  },
  expenseSubDetails: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '400',
  },
  boldPaidBy: {
    color: COLORS.cream,
    fontWeight: '600',
  },
  orangePaidBy: {
    color: COLORS.blue,
    fontWeight: '700',
  },
  splitHighlight: {
    color: '#D8B4FE',
    fontWeight: '500',
  },
  markedPaidText: {
    fontSize: 10,
    color: COLORS.green,
    fontWeight: '600',
    marginTop: 4,
  },
  expenseActionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expenseAmountText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  creatorActions: {
    flexDirection: 'row',
    gap: 4,
    marginLeft: 4,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iPaidBtn: {
    backgroundColor: 'rgba(48, 209, 88, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  iPaidBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.green,
    letterSpacing: 0.5,
  },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(48, 209, 88, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  paidBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.green,
    letterSpacing: 0.5,
  },

  // Inline edit
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineEditTitle: {
    flex: 1,
    height: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.blue,
    paddingHorizontal: 12,
    color: '#FFFFFF',
    fontSize: 13,
  },
  inlineEditAmount: {
    width: 75,
    height: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.blue,
    paddingHorizontal: 10,
    color: '#FFFFFF',
    fontSize: 13,
  },
  saveEditBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(48, 209, 88, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelEditBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Archive Section
  archiveSection: {
    marginTop: 16,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 14,
  },
  archiveToggleBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  archiveToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
  },
  archiveShowHideText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.blue,
  },
  archiveItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
    opacity: 0.65,
  },
  archiveTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
    textDecorationLine: 'line-through',
  },
  archiveSub: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  archiveAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },

  // Modals Backdrops & Cards
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  settleModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(32, 24, 28, 0.95)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.35)',
    padding: 24,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.appleCard,
  },
  shieldIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 69, 58, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  settleModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FF6961',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  settleModalBody: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalConfirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.red,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.appleButton,
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Split Modal
  splitModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(24, 26, 34, 0.96)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.appleCard,
  },
  splitModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  splitHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  splitModalTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  modalCloseCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitSubHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  splitSubLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
  selectAllBtn: {
    backgroundColor: 'rgba(48, 209, 88, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  selectAllText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.blue,
    letterSpacing: 1,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  memberRowSelected: {
    backgroundColor: 'rgba(59, 130, 246, 0.10)',
    borderColor: 'rgba(59, 130, 246, 0.40)',
  },
  memberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  dotGreen: {
    backgroundColor: COLORS.green,
  },
  dotGray: {
    backgroundColor: COLORS.textMuted,
  },
  memberNameText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  memberNameTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  memberRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  youBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.green,
    backgroundColor: 'rgba(48, 209, 88, 0.14)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  offlineBadge: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: COLORS.blue,
    borderColor: COLORS.blue,
  },
  doneSplitBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.appleButton,
  },
  doneSplitText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
