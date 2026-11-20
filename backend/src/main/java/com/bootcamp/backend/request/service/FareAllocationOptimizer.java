package com.bootcamp.backend.request.service;

import java.math.*;
import java.util.*;
import java.util.function.ToLongFunction;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.request.service.CargoAllocation.*;

/** Fixed fleet, fixed visit order. Bounded search; the feasible baseline is always retained. */
public final class FareAllocationOptimizer {
    private FareAllocationOptimizer() {}
    private static final int MAX_EVALUATIONS = 2000;
    private static final int MAX_NODES = 20000;

    public static List<CargoPlan> optimize(List<CargoPlan> baseline, BigDecimal tonnage,
            boolean roundTrip, ToLongFunction<List<CargoPlan>> cost) {
        if (baseline.size() < 2 || baseline.stream().anyMatch(Objects::isNull)) return baseline;
        var search = new Search(baseline, tonnage, roundTrip, cost);
        // Tiny requests: enumerate package distributions, with explicit work limits.
        if (search.lots.stream().mapToInt(CargoRow::quantity).sum() <= 12 && baseline.size() <= 3)
            search.enumerate(0, 0, search.lots.getFirst().quantity());
        else search.improve();
        return search.best;
    }

    private static final class Search {
        final List<CargoRow> lots = new ArrayList<>();
        final Input input;
        final List<CargoPlan> baseline;
        final ToLongFunction<List<CargoPlan>> cost;
        final int[][] counts;
        List<CargoPlan> best;
        int[][] bestCounts;
        long bestCost;
        int evaluations, nodes;

        Search(List<CargoPlan> baseline, BigDecimal tonnage, boolean roundTrip,
                ToLongFunction<List<CargoPlan>> cost) {
            this.baseline = baseline;
            this.cost = cost;
            input = new Input(roundTrip ? TripType.ROUND_TRIP : TripType.ONE_WAY,
                baseline.getFirst().stopTypes().size(), baseline.size(), tonnage,
                null, baseline.getFirst().unit(), null, null, List.of());
            baseline.forEach(p -> lots.addAll(p.rows()));
            counts = new int[lots.size()][baseline.size()];
            int row = 0;
            for (int vehicle = 0; vehicle < baseline.size(); vehicle++)
                for (var lot : baseline.get(vehicle).rows()) counts[row++][vehicle] = lot.quantity();
            best = baseline;
            bestCounts = copy(counts);
            bestCost = cost.applyAsLong(baseline);
        }

        boolean exhausted() { return evaluations >= MAX_EVALUATIONS || nodes >= MAX_NODES; }

        void enumerate(int row, int vehicle, int remaining) {
            if (exhausted()) return;
            nodes++;
            if (vehicle == baseline.size()-1) {
                counts[row][vehicle] = remaining;
                if (row+1 == lots.size()) evaluate();
                else enumerate(row+1, 0, lots.get(row+1).quantity());
                return;
            }
            for (int q=0; q<=remaining && !exhausted(); q++) {
                counts[row][vehicle] = q;
                enumerate(row, vehicle+1, remaining-q);
            }
        }

        // Larger requests: consolidate lots or move one package, then try whole-lot swaps.
        void improve() {
            boolean changed = true;
            while (changed && !exhausted()) {
                long before = bestCost;
                for (int row=0; row<lots.size() && !exhausted(); row++) {
                    for (int from=0; from<baseline.size() && !exhausted(); from++) {
                        for (int to=0; to<baseline.size() && !exhausted(); to++) {
                            if (from == to) continue;
                            restore();
                            int available = counts[row][from];
                            if (available == 0) continue;
                            for (int amount : new int[]{available, 1}) {
                                restore();
                                if (counts[row][from] < amount) continue;
                                counts[row][from] -= amount;
                                counts[row][to] += amount;
                                evaluate();
                            }
                        }
                    }
                }
                for (int a=0; a<lots.size() && !exhausted(); a++)
                    for (int b=a+1; b<lots.size() && !exhausted(); b++)
                        for (int x=0; x<baseline.size() && !exhausted(); x++)
                            for (int y=x+1; y<baseline.size() && !exhausted(); y++) {
                                restore();
                                int qa=counts[a][x], qb=counts[b][y];
                                if (qa == 0 || qb == 0) continue;
                                counts[a][x]=0; counts[a][y]+=qa;
                                counts[b][y]=0; counts[b][x]+=qb;
                                evaluate();
                            }
                changed = bestCost < before;
            }
        }

        void evaluate() {
            if (exhausted()) return;
            evaluations++;
            var rows = new ArrayList<List<CargoRow>>();
            for (int v=0; v<baseline.size(); v++) rows.add(new ArrayList<>());
            for (int r=0; r<lots.size(); r++) {
                var lot = lots.get(r);
                int cumulative = 0;
                BigDecimal previous = BigDecimal.ZERO;
                for (int v=0; v<baseline.size(); v++) {
                    int q=counts[r][v];
                    if (q == 0) continue;
                    cumulative += q;
                    var weight = lot.weightKg().multiply(BigDecimal.valueOf(cumulative))
                        .divide(BigDecimal.valueOf(lot.quantity()), 2, RoundingMode.HALF_UP);
                    var part = weight.subtract(previous);
                    if (part.signum() <= 0) return;
                    rows.get(v).add(new CargoRow(lot.name(), lot.pickupSeq(), lot.deliverySeq(), q, part));
                    previous = weight;
                }
            }
            List<CargoPlan> candidate;
            try {
                candidate = rows.stream().map(r -> CargoAllocation.validatedPlan(input, r, input.unit())).toList();
            } catch (BusinessException invalid) { return; }
            long candidateCost = cost.applyAsLong(candidate);
            if (candidateCost < bestCost) {
                bestCost = candidateCost;
                best = candidate;
                bestCounts = copy(counts);
            }
        }

        void restore() {
            for (int i=0; i<counts.length; i++) System.arraycopy(bestCounts[i],0,counts[i],0,counts[i].length);
        }
        static int[][] copy(int[][] source) { return Arrays.stream(source).map(int[]::clone).toArray(int[][]::new); }
    }
}
