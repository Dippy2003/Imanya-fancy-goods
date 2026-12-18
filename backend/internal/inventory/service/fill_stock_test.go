package service

import (
	"context"
	"testing"
)

func TestFillStockRejectsBadTarget(t *testing.T) {
	s := &inventoryService{}
	for _, target := range []int{0, -5, MaxFillStockTarget + 1} {
		if _, err := s.FillStock(context.Background(), "", target, "", ""); err == nil {
			t.Errorf("FillStock(%d) should fail", target)
		}
	}
}
