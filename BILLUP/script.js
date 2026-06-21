(function() {
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    // Particles canvas
    const particlesCanvas = $('#particles-canvas');
    const ctx = particlesCanvas.getContext('2d');
    let particles = [];
    const PARTICLE_COUNT = 70;

    function resizeCanvas() {
        particlesCanvas.width = window.innerWidth;
        particlesCanvas.height = window.innerHeight;
    }
    function createParticles() {
        particles = [];
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            particles.push({
                x: Math.random() * particlesCanvas.width,
                y: Math.random() * particlesCanvas.height,
                r: Math.random() * 2 + 0.8,
                vx: (Math.random() - 0.5) * 0.4,
                vy: -(Math.random() * 0.6 + 0.2),
                alpha: Math.random() * 0.5 + 0.2,
                pulse: Math.random() * Math.PI * 2,
            });
        }
    }
    function animateParticles() {
        ctx.clearRect(0, 0, particlesCanvas.width, particlesCanvas.height);
        for (let p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.pulse += 0.015;
            const alphaMod = p.alpha + Math.sin(p.pulse) * 0.15;
            if (p.y < -10) { p.y = particlesCanvas.height + 10; p.x = Math.random() * particlesCanvas.width; }
            if (p.x < -10) p.x = particlesCanvas.width + 10;
            if (p.x > particlesCanvas.width + 10) p.x = -10;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(185,164,255,${Math.max(0,Math.min(1,alphaMod))})`;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(185,164,255,${Math.max(0,Math.min(1,alphaMod*0.25))})`;
            ctx.fill();
        }
        requestAnimationFrame(animateParticles);
    }

    resizeCanvas();
    createParticles();
    animateParticles();
    window.addEventListener('resize', () => { resizeCanvas(); createParticles(); });

    // Toast notification
    const toast = $('#toast');
    let toastTimer;
    function showToast(msg) {
        if (toastTimer) clearTimeout(toastTimer);
        toast.textContent = msg;
        toast.classList.add('show');
        toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    }

    // State
    let people = [];
    let items = [];
    let taxPercent = 5;
    let tipPercent = 10;
    let currentStep = 1;
    let computedResults = null;
    let selectedPayerIndex = null;
    let settleUpTransfers = [];

    // Step navigation
    const stepCards = {
        1: $('#step1Card'),
        2: $('#step2Card'),
        3: $('#step3Card'),
        4: $('#step4Card'),
        5: $('#step5Card'),
    };

    function goToStep(step) {
        currentStep = step;
        Object.keys(stepCards).forEach(s => {
            stepCards[s].style.display = s == step ? '' : 'none';
        });
        updateProgressSteps();
        if (step === 3) updateSubtotalDisplay();
        if (step === 4) renderResults();
        if (step === 5) renderSettleUp();
        const card = stepCards[step];
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function updateProgressSteps() {
        const steps = $$('.progress-step');
        steps.forEach(el => {
            const s = parseInt(el.dataset.step);
            el.classList.remove('active', 'done');
            if (s === currentStep) el.classList.add('active');
            if (s < currentStep) el.classList.add('done');
        });
        const nextBtn = $('#goToStep2');
        if (nextBtn) nextBtn.disabled = people.length < 2;
    }

    // Render people
    const peopleContainer = $('#peopleContainer');
    const noPeopleMsg = $('#noPeopleMsg');
    function renderPeople() {
        peopleContainer.innerHTML = '';
        if (people.length === 0) {
            peopleContainer.appendChild(noPeopleMsg);
            noPeopleMsg.style.display = '';
        } else {
            noPeopleMsg.style.display = 'none';
            people.forEach((p, i) => {
                const tag = document.createElement('span');
                tag.className = 'person-tag';
                tag.innerHTML = `${p.name} <span class="remove-person" data-index="${i}" title="Remove">×</span>`;
                peopleContainer.appendChild(tag);
            });
        }
        updateProgressSteps();
        if (currentStep === 2) renderItems();
        if (currentStep === 3) updateSubtotalDisplay();
        if (currentStep === 4) renderResults();
        if (currentStep === 5) renderSettleUp();
    }

    peopleContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('remove-person')) {
            const idx = parseInt(e.target.dataset.index);
            if (!isNaN(idx) && idx >= 0 && idx < people.length) {
                const removedName = people[idx].name;
                people.splice(idx, 1);
                // update item assignments
                items.forEach(item => {
                    const newSet = new Set();
                    item.assignedTo.forEach(i => {
                        if (i > idx) newSet.add(i - 1);
                        else if (i < idx) newSet.add(i);
                    });
                    item.assignedTo = newSet;
                });
                if (selectedPayerIndex !== null) {
                    if (selectedPayerIndex === idx) selectedPayerIndex = null;
                    else if (selectedPayerIndex > idx) selectedPayerIndex--;
                }
                renderPeople();
                showToast(`Removed ${removedName}`);
            }
        }
    });

    $('#addPersonBtn').addEventListener('click', () => {
        const name = $('#personNameInput').value.trim();
        if (!name) { showToast('Please enter a name'); return; }
        if (people.some(p => p.name.toLowerCase() === name.toLowerCase())) {
            showToast('Name already exists');
            return;
        }
        people.push({ name });
        $('#personNameInput').value = '';
        $('#personNameInput').focus();
        renderPeople();
        showToast(`${name} added!`);
    });
    $('#personNameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#addPersonBtn').click(); });

    // Render items
    const itemsContainer = $('#itemsContainer');
    const noItemsMsg = $('#noItemsMsg');
    function renderItems() {
        itemsContainer.innerHTML = '';
        if (items.length === 0) {
            itemsContainer.appendChild(noItemsMsg);
            noItemsMsg.style.display = '';
        } else {
            noItemsMsg.style.display = 'none';
            items.forEach((item, itemIndex) => {
                const row = document.createElement('div');
                row.className = 'item-row';
                row.style.animationDelay = `${itemIndex * 0.04}s`;

                const nameSpan = document.createElement('span');
                nameSpan.className = 'item-name';
                nameSpan.textContent = item.name;

                const priceWrapper = document.createElement('span');
                priceWrapper.className = 'item-price';
                const priceInput = document.createElement('input');
                priceInput.type = 'number';
                priceInput.min = '0.01';
                priceInput.step = '0.01';
                priceInput.value = item.price;
                priceInput.className = 'price-input';
                priceInput.addEventListener('change', () => {
                    const newPrice = parseFloat(priceInput.value);
                    if (!isNaN(newPrice) && newPrice > 0) {
                        items[itemIndex].price = newPrice;
                        if (currentStep === 3) updateSubtotalDisplay();
                    }
                });
                priceWrapper.appendChild(priceInput);

                const chipsWrap = document.createElement('span');
                chipsWrap.className = 'assign-chips';
                people.forEach((p, pi) => {
                    const chip = document.createElement('span');
                    chip.className = 'assign-chip';
                    if (item.assignedTo.has(pi)) chip.classList.add('selected');
                    chip.textContent = p.name;
                    chip.addEventListener('click', () => {
                        if (item.assignedTo.has(pi)) item.assignedTo.delete(pi);
                        else item.assignedTo.add(pi);
                        renderItems();
                    });
                    chipsWrap.appendChild(chip);
                });
                const allChip = document.createElement('span');
                allChip.className = 'assign-chip';
                if (item.assignedTo.size === people.length || item.assignedTo.size === 0)
                    allChip.classList.add('selected');
                allChip.textContent = 'All';
                allChip.addEventListener('click', () => {
                    if (item.assignedTo.size === people.length) item.assignedTo.clear();
                    else people.forEach((_, pi) => item.assignedTo.add(pi));
                    renderItems();
                });
                chipsWrap.appendChild(allChip);

                const removeBtn = document.createElement('button');
                removeBtn.className = 'btn btn-danger btn-xs';
                removeBtn.textContent = '✕';
                removeBtn.title = 'Remove item';
                removeBtn.addEventListener('click', () => {
                    items.splice(itemIndex, 1);
                    renderItems();
                    if (currentStep === 3) updateSubtotalDisplay();
                    showToast('Item removed');
                });

                row.appendChild(nameSpan);
                row.appendChild(priceWrapper);
                row.appendChild(chipsWrap);
                row.appendChild(removeBtn);
                itemsContainer.appendChild(row);
            });
        }
        updateSubtotalDisplay();
    }

    function updateSubtotalDisplay() {
        const subtotal = items.reduce((sum, item) => sum + item.price, 0);
        $('#subtotalDisplay').textContent = `₹${subtotal.toFixed(2)}`;
        taxPercent = parseFloat($('#taxPercent').value) || 0;
        tipPercent = parseFloat($('#tipPercent').value) || 0;
    }

    $('#addItemBtn').addEventListener('click', () => {
        const name = $('#itemNameInput').value.trim();
        const price = parseFloat($('#itemPriceInput').value);
        if (!name) { showToast('Enter item name'); return; }
        if (isNaN(price) || price <= 0) { showToast('Enter valid price'); return; }
        items.push({ name, price, assignedTo: new Set() });
        $('#itemNameInput').value = '';
        $('#itemPriceInput').value = '';
        $('#itemNameInput').focus();
        renderItems();
        showToast(`"${name}" added`);
    });
    $('#itemPriceInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#addItemBtn').click(); });
    $('#itemNameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            if ($('#itemPriceInput').value) $('#addItemBtn').click();
            else $('#itemPriceInput').focus();
        }
    });

    // Presets
    $('#presetRow').addEventListener('click', (e) => {
        const chip = e.target.closest('.preset-chip');
        if (!chip) return;
        const name = chip.dataset.name;
        const price = parseFloat(chip.dataset.price);
        items.push({ name, price, assignedTo: new Set() });
        renderItems();
        showToast(`Preset: "${name}" added`);
    });

    // Calculate
    function calculateSplit() {
        taxPercent = parseFloat($('#taxPercent').value) || 0;
        tipPercent = parseFloat($('#tipPercent').value) || 0;
        const subtotal = items.reduce((sum, item) => sum + item.price, 0);
        const taxAmount = subtotal * (taxPercent / 100);
        const tipAmount = subtotal * (tipPercent / 100);
        const totalBill = subtotal + taxAmount + tipAmount;

        const personItemTotals = new Array(people.length).fill(0);
        items.forEach(item => {
            const assigned = item.assignedTo.size > 0 ? item.assignedTo : new Set(people.map((_, i) => i));
            const shareCount = assigned.size;
            if (shareCount > 0) {
                const sharePerPerson = item.price / shareCount;
                assigned.forEach(pi => { if (pi < people.length) personItemTotals[pi] += sharePerPerson; });
            }
        });

        const personTotals = personItemTotals.map(pt => {
            const proportion = subtotal > 0 ? pt / subtotal : (people.length > 0 ? 1 / people.length : 0);
            return pt + (taxAmount * proportion) + (tipAmount * proportion);
        });

        computedResults = { personTotals, personItemTotals, subtotal, taxAmount, tipAmount, totalBill };
        return computedResults;
    }

    function renderResults() {
        if (!computedResults) calculateSplit();
        const r = computedResults;
        const container = $('#resultsContainer');
        container.innerHTML = '';
        if (people.length === 0) {
            container.innerHTML = '<div class="empty-state"><span class="emoji">😕</span>Add people first</div>';
            return;
        }
        people.forEach((p, i) => {
            const div = document.createElement('div');
            div.className = 'result-person';
            div.style.animationDelay = `${i * 0.08}s`;
            div.innerHTML = `
                <span style="font-weight:600;">${p.name}</span>
                <span style="font-size:0.78rem;color:var(--text-muted);">Items: ₹${r.personItemTotals[i]?.toFixed(2) || '0.00'}</span>
                <span class="amount">₹${r.personTotals[i]?.toFixed(2) || '0.00'}</span>
            `;
            container.appendChild(div);
        });
        $('#totalBillDisplay').textContent = `₹${r.totalBill.toFixed(2)}`;
        const detailLine = document.createElement('p');
        detailLine.style.cssText = 'font-size:0.75rem;color:var(--text-muted);margin-top:6px;';
        detailLine.textContent = `Subtotal ₹${r.subtotal.toFixed(2)} + Tax ${taxPercent}% (₹${r.taxAmount.toFixed(2)}) + Tip ${tipPercent}% (₹${r.tipAmount.toFixed(2)})`;
        container.appendChild(detailLine);
    }

    function renderSettleUp() {
        if (!computedResults) calculateSplit();
        const r = computedResults;
        $('#paidByContainer').innerHTML = '';
        $('#settleUpContainer').innerHTML = '';
        $('#copySummaryBtn').style.display = 'none';
        selectedPayerIndex = null;
        settleUpTransfers = [];

        if (people.length === 0) {
            $('#settleUpContainer').innerHTML = '<div class="empty-state"><span class="emoji">😕</span>No people to settle</div>';
            return;
        }

        people.forEach((p, i) => {
            const opt = document.createElement('span');
            opt.className = 'paid-by-option';
            opt.textContent = p.name;
            opt.dataset.index = i;
            opt.addEventListener('click', () => {
                $$('.paid-by-option').forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');
                selectedPayerIndex = i;
                computeSettleUp(i);
            });
            $('#paidByContainer').appendChild(opt);
        });

        const multiOpt = document.createElement('span');
        multiOpt.className = 'paid-by-option';
        multiOpt.textContent = '💰 Multiple Paid';
        multiOpt.dataset.index = 'multi';
        multiOpt.addEventListener('click', () => {
            $$('.paid-by-option').forEach(o => o.classList.remove('selected'));
            multiOpt.classList.add('selected');
            selectedPayerIndex = null;
            computeSettleUpMulti();
        });
        $('#paidByContainer').appendChild(multiOpt);
    }

    function computeSettleUp(payerIndex) {
        const r = computedResults;
        const transfers = [];
        people.forEach((p, i) => {
            if (i === payerIndex) return;
            if (r.personTotals[i] > 0.005) transfers.push({ from: i, to: payerIndex, amount: r.personTotals[i] });
        });
        settleUpTransfers = transfers;
        displaySettleUpTransfers(transfers);
    }

    function computeSettleUpMulti() {
        const r = computedResults;
        $('#settleUpContainer').innerHTML = `
            <div style="text-align:center;padding:20px;">
                <p style="color:var(--text-muted);margin-bottom:12px;">Each person's share:</p>
                ${people.map((p,i) => `
                    <div class="result-person" style="animation-delay:${i*0.06}s;">
                        <span style="font-weight:600;">${p.name}</span>
                        <span class="amount">₹${r.personTotals[i]?.toFixed(2) || '0.00'}</span>
                    </div>
                `).join('')}
                <p style="font-size:0.75rem;color:var(--text-muted);margin-top:10px;">💡 Select a person above to see transfers.</p>
            </div>`;
        settleUpTransfers = [];
        $('#copySummaryBtn').style.display = 'none';
    }

    function displaySettleUpTransfers(transfers) {
        const container = $('#settleUpContainer');
        container.innerHTML = '';
        if (transfers.length === 0) {
            container.innerHTML = '<div class="empty-state"><span class="emoji">✅</span>Everyone is settled up!</div>';
            $('#copySummaryBtn').style.display = 'none';
            return;
        }
        transfers.forEach((t, idx) => {
            const card = document.createElement('div');
            card.className = 'settle-card';
            card.style.animationDelay = `${idx * 0.1}s`;
            card.innerHTML = `
                <span class="settle-from">${people[t.from]?.name || '?'}</span>
                <span class="settle-arrow">➜</span>
                <span class="settle-to">${people[t.to]?.name || '?'}</span>
                <span class="settle-amount">₹${t.amount.toFixed(2)}</span>
            `;
            container.appendChild(card);
        });
        $('#copySummaryBtn').style.display = '';
        settleUpTransfers = transfers;
    }

    // Copy summary
    $('#copySummaryBtn').addEventListener('click', () => {
        if (settleUpTransfers.length === 0) { showToast('Nothing to copy'); return; }
        const r = computedResults;
        let text = '🧾 *Smart Split — Settle Up Summary*\n';
        text += `────────────────────\n`;
        text += `Total Bill: ₹${r.totalBill.toFixed(2)}\n`;
        text += `(incl. Tax ${taxPercent}% + Tip ${tipPercent}%)\n\n`;
        text += `*Transfers:*\n`;
        settleUpTransfers.forEach(t => {
            text += `  ${people[t.from]?.name} ➜ ${people[t.to]?.name}: ₹${t.amount.toFixed(2)}\n`;
        });
        text += `────────────────────\n`;
        text += `🔗 Split with Smart Split\n`;
        navigator.clipboard.writeText(text).then(() => showToast('📋 Copied! Paste in WhatsApp')).catch(() => showToast('Copy failed'));
    });

    // Navigation buttons
    $('#goToStep2').addEventListener('click', () => { if (people.length < 2) { showToast('Add at least 2 people'); return; } goToStep(2); renderItems(); });
    $('#goToStep3').addEventListener('click', () => { if (items.length === 0) { showToast('Add at least 1 item'); return; } goToStep(3); });
    $('#calculateBtn').addEventListener('click', () => { if (items.length === 0) { showToast('Add at least 1 item'); return; } calculateSplit(); goToStep(4); renderResults(); triggerCelebration(); });
    $('#goToStep5').addEventListener('click', () => { if (!computedResults) calculateSplit(); goToStep(5); renderSettleUp(); });
    $('#backToStep1').addEventListener('click', () => goToStep(1));
    $('#backToStep2').addEventListener('click', () => { goToStep(2); renderItems(); });
    $('#backToStep3').addEventListener('click', () => { goToStep(3); updateSubtotalDisplay(); });
    $('#backToStep4').addEventListener('click', () => { goToStep(4); renderResults(); });
    $('#resetAllBtn').addEventListener('click', () => {
        people = []; items = []; taxPercent = 5; tipPercent = 10; computedResults = null; selectedPayerIndex = null; settleUpTransfers = [];
        $('#taxPercent').value = 5; $('#tipPercent').value = 10;
        renderPeople(); renderItems(); goToStep(1); showToast('🔄 All cleared!');
    });

    // Step click via progress
    $('#progressSteps').addEventListener('click', (e) => {
        const stepEl = e.target.closest('.progress-step');
        if (!stepEl) return;
        const targetStep = parseInt(stepEl.dataset.step);
        if (targetStep === currentStep) return;
        if (targetStep < currentStep) {
            goToStep(targetStep);
            if (targetStep === 2) renderItems();
            if (targetStep === 3) updateSubtotalDisplay();
            if (targetStep === 4) renderResults();
            if (targetStep === 5) renderSettleUp();
        } else if (targetStep === 2 && people.length >= 2) { goToStep(2); renderItems(); }
        else if (targetStep === 3 && items.length > 0) { goToStep(3); updateSubtotalDisplay(); }
        else if (targetStep === 4 && computedResults) { goToStep(4); renderResults(); }
        else if (targetStep === 5 && computedResults) { goToStep(5); renderSettleUp(); }
        else { showToast('Complete previous steps first'); }
    });

    // Tax/Tip live update
    $('#taxPercent').addEventListener('input', () => { taxPercent = parseFloat($('#taxPercent').value) || 0; updateSubtotalDisplay(); });
    $('#tipPercent').addEventListener('input', () => { tipPercent = parseFloat($('#tipPercent').value) || 0; updateSubtotalDisplay(); });

    // Celebration confetti
    function triggerCelebration() {
        const card = stepCards[4];
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const colors = ['#b9a4ff', '#2ee6c8', '#4ade80', '#facc15', '#f87171', '#c084fc', '#fb923c'];
        for (let i = 0; i < 50; i++) {
            const spark = document.createElement('span');
            spark.style.cssText = `
                position:fixed;
                left:${cx}px;top:${cy}px;
                width:${Math.random()*10+4}px;
                height:${Math.random()*10+4}px;
                background:${colors[Math.floor(Math.random()*colors.length)]};
                border-radius:${Math.random()>0.5?'50%':'3px'};
                pointer-events:none;
                z-index:999;
                transition:all ${Math.random()*0.8+0.5}s cubic-bezier(0,0.7,0.3,1);
                opacity:1;
            `;
            document.body.appendChild(spark);
            requestAnimationFrame(() => {
                spark.style.transform = `translate(${(Math.random()-0.5)*350}px,${(Math.random()-0.5)*350}px) scale(0)`;
                spark.style.opacity = '0';
            });
            setTimeout(() => spark.remove(), 1500);
        }
    }

    // Init
    renderPeople();
    renderItems();
    goToStep(1);
    updateProgressSteps();

    console.log('🧾 Smart Split Premium ready!');
    console.log('✨ Designed with peak typography & premium micro-interactions');
    console.log('🔗 Built for Digital Heroes — https://digitalheroesco.com');
})();